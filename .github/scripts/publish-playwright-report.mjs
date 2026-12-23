// Publishes one e2e matrix job's Playwright results to the pull request's
// Artifacts tab, so a reviewer reads them on the PR instead of downloading and
// unzipping the job artifact.
//
// Contract, consumed by the "Publish Playwright report" step in deploy.yml:
//   - reads apps/web/junit-report.xml and the failure screenshots Playwright
//     wrote to apps/web/test-results/, both relative to the current directory;
//   - publishes the Markdown summary under a name derived from the OS and
//     project, replacing the same-named artifact from an earlier run;
//   - publishes with `gh pr-artifact`, which associates the version with the
//     pull request head commit by itself;
//   - never fails the job. Evidence is a courtesy, and the PR artifacts
//     preview may not be enabled on the account running it.
//
// Environment: GH_TOKEN, GH_REPO, PR_NUMBER, MATRIX_OS, MATRIX_PROJECT,
// PLAYWRIGHT_REPORT_DIR (optional).

import { execFileSync } from "node:child_process"
import {
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	statSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, posix, relative, sep } from "node:path"

const MAX_SCREENSHOTS = 12
const MAX_SCREENSHOT_BYTES = 4 * 1024 * 1024
const SCREENSHOT_PATTERN = /\.(png|jpe?g|webp|gif)$/i

const warn = (message) =>
	console.log(`::warning title=Pull request artifact::${message}`)

const reportDir = process.env.PLAYWRIGHT_REPORT_DIR ?? "apps/web"
const os = process.env.MATRIX_OS ?? process.env.RUNNER_OS ?? "unknown"
const project = process.env.MATRIX_PROJECT ?? "e2e"

const decodeEntities = (value) =>
	value
		.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
		.replace(/&#x([\da-f]+);/gi, (_, code) =>
			String.fromCodePoint(Number.parseInt(code, 16))
		)
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&amp;/g, "&")

const attribute = (chunk, name) => {
	const match = chunk.match(new RegExp(`\\b${name}="([^"]*)"`))
	return match ? decodeEntities(match[1]) : undefined
}

function parseJunit(xml) {
	const cases = []
	for (const chunk of xml.split(/<testcase\b/).slice(1)) {
		const body = chunk.split(/<\/testcase>/)[0] ?? chunk
		const outcome = /<failure\b/.test(body)
			? "failed"
			: /<error\b/.test(body)
				? "errored"
				: /<skipped\b/.test(body)
					? "skipped"
					: "passed"
		const failure = body.match(
			/<(?:failure|error)\b[^>]*>([\s\S]*?)<\/(?:failure|error)>/
		)
		const message = attribute(
			body.match(/<(?:failure|error)\b[^>]*>/)?.[0] ?? "",
			"message"
		)
		cases.push({
			name: attribute(body, "name") ?? "unnamed",
			file: attribute(body, "file") ?? attribute(body, "classname"),
			time: Number(attribute(body, "time") ?? 0),
			outcome,
			detail: (message ?? (failure ? decodeEntities(failure[1]) : "")).trim(),
		})
	}
	return cases
}

function collectScreenshots(directory, files = []) {
	if (!existsSync(directory)) return files
	for (const entry of readdirSync(directory, { withFileTypes: true })) {
		const path = join(directory, entry.name)
		if (entry.isDirectory()) collectScreenshots(path, files)
		else if (SCREENSHOT_PATTERN.test(entry.name)) files.push(path)
	}
	return files.sort((a, b) => a.localeCompare(b))
}

const formatDuration = (seconds) => {
	const total = Math.round(seconds)
	if (total < 60) return `${total}s`
	return `${Math.floor(total / 60)}m ${total % 60}s`
}

const leadingLines = (text, count = 3, limit = 300) =>
	text
		.split("\n")
		.map((part) => part.trim())
		.filter((part) => part.length !== 0)
		.slice(0, count)
		.map((part) => (part.length > limit ? `${part.slice(0, limit)}…` : part))

const toPosix = (path) => path.split(sep).join(posix.sep)

function compose(cases, screenshots) {
	const failed = cases.filter(
		(test) => test.outcome === "failed" || test.outcome === "errored"
	)
	const skipped = cases.filter((test) => test.outcome === "skipped")
	const passed = cases.length - failed.length - skipped.length
	const duration = cases.reduce((total, test) => total + test.time, 0)
	const verdict = failed.length !== 0 ? "**Failed**" : "**Passed**"
	const counts = [
		`${passed} passed`,
		`${failed.length} failed`,
		`${skipped.length} skipped`,
	].join(", ")

	const report = process.env.REPORT_URL
		? `[Read the full HTML report](${process.env.REPORT_URL}) · `
		: ""

	const lines = [
		`# Playwright e2e — ${os}, ${project}`,
		"",
		`${verdict} — ${counts} in ${formatDuration(duration)}.`,
		"",
		`${report}[Workflow run](${process.env.RUN_URL ?? ""}) · traces and video stay in the \`playwright-report-${os}-${project}\` job artifact, kept for 7 days.`,
	]

	if (failed.length !== 0) {
		lines.push("", "## Failures", "")
		for (const test of failed) {
			const where = test.file ? `${test.file} › ` : ""
			lines.push(`- \`${where}${test.name}\``)
			for (const detail of leadingLines(test.detail)) lines.push(`  ${detail}`)
		}
	}

	if (screenshots.length !== 0) {
		lines.push("", "## Screenshots", "")
		for (const { path, caption } of screenshots)
			lines.push(`![${caption}](./${path})`, "")
	}

	lines.push(
		"",
		"_Published by the Test E2E workflow; re-running it updates this artifact._",
		""
	)
	return lines.join("\n")
}

function main() {
	const pr = process.env.PR_NUMBER
	if (!pr) {
		warn("No pull request number, skipping.")
		return
	}

	const junitPath = join(reportDir, "junit-report.xml")
	if (!existsSync(junitPath)) {
		warn(`No ${junitPath} to publish, skipping.`)
		return
	}

	const cases = parseJunit(readFileSync(junitPath, "utf8"))
	const attachments = []

	let budget = MAX_SCREENSHOT_BYTES
	for (const file of collectScreenshots(join(reportDir, "test-results"))) {
		if (attachments.length >= MAX_SCREENSHOTS) {
			warn(`Attaching the first ${MAX_SCREENSHOTS} screenshots only.`)
			break
		}
		const { size } = statSync(file)
		if (size > budget) continue
		budget -= size
		const path = toPosix(relative(process.cwd(), file))
		attachments.push({
			path,
			caption: toPosix(relative(join(reportDir, "test-results"), file)),
		})
	}

	const name = `Playwright e2e - ${os} - ${project}`
	const directory = mkdtempSync(join(tmpdir(), "playwright-artifact-"))
	const bodyPath = join(directory, "playwright.md")
	writeFileSync(bodyPath, compose(cases, attachments))

	const args = [
		"pr-artifact",
		"publish",
		pr,
		`${bodyPath}#${name}`,
		...attachments.flatMap((attachment) => ["--attach", attachment.path]),
		...(process.env.GH_REPO ? ["--repo", process.env.GH_REPO] : []),
	]
	console.log(`Publishing "${name}" for pull request ${pr}.`)
	execFileSync("gh", args, { stdio: "inherit" })
}

try {
	main()
} catch (error) {
	warn(
		`Publishing failed, continuing: ${String(typeof error === "object" && error != null && "message" in error ? error.message : error)}`
	)
}
