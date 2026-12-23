// Summarise the Playwright run as Markdown and publish it to the pull request's
// Artifacts tab, with each failure's screenshot and recording attached.
//
// The Playwright index.html is deliberately not published: its whole body is
// drawn by one inline <script>, and GitHub previews HTML artifacts in a
// sandbox that does not run scripts, so the iframe comes up empty. GitHub
// also only supports attachments on Markdown artifacts, not on HTML ones.
//
// Run from the repository root:
//   node .github/scripts/publish-playwright-report.mjs <pull-request> [artifact-name]
//
// Needs the json reporter, see reporter in apps/web/playwright.config.ts.
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import path from "node:path"

const resultsFile = "apps/web/test-results/results.json"
const bodyFile = "apps/web/test-results/report.md"
const ansi = /\u001b\[[0-9;]*m/g

const [pr, name = "verification-report"] = process.argv.slice(2)

if (!pr) {
	console.error("usage: publish-playwright-report.mjs <pull-request> [artifact-name]")
	process.exit(1)
}

if (!existsSync(resultsFile)) {
	console.log(`No ${resultsFile}: these e2e tests did not run, nothing to publish.`)
	process.exit(0)
}

const results = JSON.parse(readFileSync(resultsFile, "utf8"))
// Repo-relative POSIX path, or the absolute one when the file sits outside the
// repository, as a location inside a dependency's sources can.
const posix = (file) => {
 const rel = path.relative(process.cwd(), path.resolve(file))
 return rel.startsWith("..") ? path.resolve(file) : rel.split(path.sep).join("/")
}
const media = new Map() // attached files, keyed by their repo-relative path

// The report is built from the flat list of tests: each one carries its own
// project, status, error and attachments.
const tests = []
for (const suite of results.suites) collect(suite)

function collect(suite, specs = []) {
	const parents = suite.title ? [...specs, suite.title.replaceAll(path.sep, "/")] : specs
	for (const spec of suite.specs ?? []) tests.push({ spec, parents })
	for (const child of suite.suites ?? []) collect(child, parents)
}

const failures = []
const flaky = []
for (const { spec, parents } of tests) {
	for (const test of spec.tests) {
		if (test.status === "unexpected") failures.push({ spec, parents, test })
		else if (test.status === "flaky") flaky.push({ spec, parents, test })
	}
}

const lines = [`# Playwright e2e report`, ""]
lines.push(
	`**${results.stats.expected} passed · ${results.stats.unexpected} failed · ${results.stats.flaky} flaky · ${results.stats.skipped} skipped**`,
	"",
	`Duration ${Math.round(results.stats.duration / 1000)}s. Full interactive report: the \`playwright-report\` workflow artifact of this run.`,
	""
)

if (results.errors?.length) {
	lines.push("## Run errors", "")
	for (const error of results.errors) lines.push(fence(error.message ?? String(error)), "")
}

for (const [label, list] of [["Failures", failures], ["Flaky, passed on a retry", flaky]]) {
	if (!list.length) continue
	lines.push(`## ${label}`, "")
	for (const { spec, parents, test } of list) {
		const project = test.projectName ? ` (${test.projectName})` : ""
		lines.push(`### ${[...parents, spec.title].join(" › ")}${project}`, "")
		// On a flaky test the last result passed, so its screenshot lives on the
		// failed attempt: take the newest failing result, else the newest one.
		const last = test.results.filter((r) => r.status === "failed").at(-1) ?? test.results.at(-1)
		if (last?.error) {
			lines.push(fence(clean(last.error.message ?? "")), "")
			if (last.error.location) {
				lines.push(`At \`${posix(last.error.location.file)}:${last.error.location.line}\``, "")
			}
		}
		for (const attachment of last?.attachments ?? []) {
			if (!/^(image|video)\//.test(attachment.contentType)) continue
			const file = attachment.path
			if (!existsSync(file)) continue
			const ref = `./${posix(file)}`
			// A retried test reuses its folder, so two attempts share a screenshot
			// path, and the pull request API refuses duplicate attachments.
			if (!media.has(ref)) media.set(ref, attachment.name)
			lines.push(`![${attachment.name}: ${spec.title}](${ref})`, "")
		}
	}
}

const body = lines.join("\n")
writeFileSync(bodyFile, body)

const args = ["pr-artifact", "publish", pr, "--name", name, "--body-file", bodyFile]
for (const [ref, alt] of media) args.push("--attach", `${ref}#${alt}`)

console.log(`Publishing ${bodyFile} as ${name} with ${media.size} attachment(s).`)
execFileSync("gh", args, { stdio: "inherit" })

function fence(text) {
	const marker = text.includes("```") ? "````" : "```"
	return `${marker}\n${text.trim()}\n${marker}`
}

function clean(text) {
	return text.replace(ansi, "")
}
