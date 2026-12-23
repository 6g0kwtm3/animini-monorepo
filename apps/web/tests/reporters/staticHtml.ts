// A Playwright reporter that writes a plain HTML report the way our CI needs it.
//
// GitHub shows an HTML artifact inside a sandbox that re-runs only the scripts
// found in <body>, blocks external scripts, and has no file attachments. Playwright's
// own report loads its data from a script in <head>, so that preview comes up blank.
// This reporter therefore writes static markup: inline CSS, no scripts, and screenshots
// inlined as data URLs so they travel inside the one HTML file.
//
// Configure it by path, as documented for custom reporters:
//   reporter: [["./tests/reporters/staticHtml.ts", { outputFile: "test-results/e2e-report.html" }]]
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import process from "node:process"

import type {
	FullResult,
	Reporter,
	TestCase,
	TestResult,
} from "@playwright/test/reporter"

// Keep the artifact small enough to load in the preview: a screenshot bigger than
// this is dropped, and the whole page stops inlining images past a total budget.
const maxImageBytes = 1_200_000
const imageBudget = 6_000_000

const runLabels: Record<FullResult["status"], string> = {
	passed: "all green",
	failed: "failures",
	interrupted: "interrupted",
	timedout: "timed out",
}

// Playwright error messages can carry terminal color codes; the escape is built
// rather than written so the linter does not see a control character.
const ansi = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g")

const imageTypes = new Map([
	[".jpeg", "image/jpeg"],
	[".jpg", "image/jpeg"],
	[".png", "image/png"],
	[".webp", "image/webp"],
])

export default class StaticHtmlReporter implements Reporter {
	#output: string
	#rows = new Map<string, Row>()

	constructor(options: { outputFile?: string } = {}) {
		this.#output = options.outputFile ?? "test-results/e2e-report.html"
	}

	onEnd(result: FullResult) {
		const rows = [...this.#rows.values()]
		const failed = rows.filter(
			(row) => row.everFailed && row.status !== "passed"
		)
		const flaky = rows.filter(
			(row) => row.everFailed && row.status === "passed"
		)
		const passed = rows.filter(
			(row) => !row.everFailed && row.status === "passed"
		)
		const skipped = rows.filter((row) => row.status === "skipped")

		const inline = new Inliner()
		const page = [
			head(),
			`<h1>Playwright e2e report · ${runLabels[result.status]}</h1>`,
			counts({
				passed: passed.length,
				failed: failed.length,
				flaky: flaky.length,
				skipped: skipped.length,
			}),
			environmentsTable(rows),
			filesTable(rows),
			...failed.map((row) => card(row, "Failed", inline)),
			...flaky.map((row) =>
				card(row, "Flaky, passed on a later attempt", inline)
			),
			passedList(passed),
			`</body></html>`,
		]

		void mkdirSync(path.dirname(this.#output), { recursive: true })
		writeFileSync(this.#output, page.join("\n"))
		void process.stdout.write(
			`Static HTML report: ${this.#output} (${inline.used} screenshot(s) inlined)\n`
		)
	}

	// Called once per attempt: a retried test arrives several times, so keep the
	// newest attempt and remember that an earlier one went wrong.
	onTestEnd(test: TestCase, result: TestResult) {
		// titlePath is [project, file, describe titles…, title]; the leading empty
		// part is dropped by the filter.
		const parts = test.titlePath().filter((part) => part !== "")
		const project = parts[0] ?? "default"
		// CI merges one run per operating system into this report, and the run
		// environment arrives as a tag (see testConfig.tag in playwright.config.ts).
		// Keep the environment in the key, otherwise the Linux, macOS and Windows
		// result of the same test overwrite each other.
		const environment = test.tags.join(" ")
		const key = `${project}|${environment}|${test.location.file}|${test.title}`
		const previous = this.#rows.get(key)
		const everFailed =
			(previous?.everFailed ?? false) || isProblem(result.status)

		void this.#rows.set(key, {
			project,
			environment,
			title: parts.length > 2 ? parts.slice(2).join(" > ") : test.title,
			file: relative(test.location.file),
			line: test.location.line,
			duration: result.duration,
			attempts: (previous?.attempts ?? 0) + 1,
			everFailed,
			status: result.status,
			error: previous?.error ?? result.error ?? result.errors.at(-1),
			media: mergeAttachments(previous?.media, result.attachments),
		})
	}
}

interface Row {
	project: string
	environment: string
	title: string
	file: string
	line: number
	duration: number
	attempts: number
	everFailed: boolean
	status: TestResult["status"]
	error: TestErrorLike
	media: TestResult["attachments"]
}

type TestErrorLike = undefined | { message?: string; stack?: string }

// Attempts arrive one after another; keep every attachment (a flaky test's
// screenshot comes from its failing attempt) without listing a file twice.
function mergeAttachments(
	known: TestResult["attachments"] | undefined,
	extra: TestResult["attachments"]
) {
	const seen = new Set<string>()
	const merged: TestResult["attachments"] = []
	for (const attachment of [...(known ?? []), ...extra]) {
		const key = attachment.path ?? attachment.name
		if (seen.has(key)) continue
		void seen.add(key)
		void merged.push(attachment)
	}
	return merged
}

function isProblem(status: TestResult["status"]) {
	return (
		status === "failed" || status === "timedOut" || status === "interrupted"
	)
}

function relative(file: string) {
	const windows = /[\\/]/
	const root = process.cwd()
	const normalized = file.replace(/\\/g, "/")
	const rootNormalized = root.replace(/\\/g, "/")
	return normalized.startsWith(`${rootNormalized}/`)
		? normalized.slice(rootNormalized.length + 1)
		: normalized.replace(windows, "/")
}

const entities: Record<string, string> = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&#39;",
}

function esc(text: string) {
	return text.replace(/[&<>"']/g, (char) => entities[char] ?? char)
}

function clean(text: string | undefined) {
	if (!text) return ""
	return text.replace(ansi, "").trim().slice(0, 4000)
}

function head() {
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Playwright e2e report</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root { color-scheme: light dark; --ink: #1a1d24; --muted: #5b6472; --line: #d4dae3; --fail: #c0392b; --pass: #1e7d3c; --warn: #b77700; --card: #fff; --bg: #f6f8fa; }
@media (prefers-color-scheme: dark) { :root { --ink: #e8ecf2; --muted: #9aa6b6; --line: #333a45; --fail: #f4796b; --pass: #6cd08a; --warn: #e0b25c; --card: #171a20; --bg: #0e1116; } }
body { margin: 0 auto; padding: 24px 20px 48px; max-width: 1100px; color: var(--ink); background: var(--bg); font: 15px/1.55 ui-sans-serif, system-ui, sans-serif; }
h1 { font-size: 20px; margin: 0 0 6px; }
h2 { font-size: 16px; margin: 26px 0 10px; padding-bottom: 6px; border-bottom: 1px solid var(--line); }
.chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
.chip { padding: 6px 10px; border: 1px solid var(--line); border-radius: 999px; background: var(--card); color: var(--muted); font-size: 13px; }
.chip b { color: var(--ink); font-variant-numeric: tabular-nums; }
.chip.fail b { color: var(--fail); }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { padding: 6px 9px; border-bottom: 1px solid var(--line); text-align: left; }
.num { font-variant-numeric: tabular-nums; }
.card { margin: 0 0 16px; padding: 12px 14px; border: 1px solid var(--line); border-left-width: 4px; border-radius: 8px; background: var(--card); }
.card.fail { border-left-color: var(--fail); }
.card.flaky { border-left-color: var(--warn); }
.card h3 { margin: 0 0 4px; font-size: 15px; }
.meta { margin: 0 0 10px; color: var(--muted); font-size: 13px; }
pre { margin: 10px 0; padding: 10px 12px; overflow-x: auto; border-radius: 6px; background: var(--bg); font-size: 13px; white-space: pre-wrap; }
.shots { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 12px; }
figure { margin: 0; }
img { max-width: 420px; width: 100%; height: auto; border: 1px solid var(--line); border-radius: 6px; }
figcaption { color: var(--muted); font-size: 12px; }
details { margin: 18px 0; }
summary { cursor: default; font-weight: 600; }
ul.passed { margin: 8px 0 0; padding-left: 20px; list-style: none; }
ul.passed li { color: var(--muted); }
.ok { color: var(--pass); }
</style>
</head>
<body>`
}

function counts(c: {
	failed: number
	flaky: number
	passed: number
	skipped: number
}) {
	return `<div class="chips">
<span class="chip"><b>${c.passed}</b> passed</span>
<span class="chip" data-kind="fail"><b>${c.failed}</b> failed</span>
<span class="chip"><b>${c.flaky}</b> flaky</span>
<span class="chip"><b>${c.skipped}</b> skipped</span>
</div>`
}

// One row per merged run, so a reader can see which operating system went red
// without opening every card.
function environmentsTable(rows: Row[]) {
	const groups = new Map<string, Row[]>()
	for (const row of rows) {
		const list = groups.get(row.environment) ?? []
		void groups.set(row.environment, [...list, row])
	}
	const body = [...groups.entries()]
		.sort((a, b) => a[0].localeCompare(b[0]))
		.map(
			([environment, group]) =>
				`<tr><td>${esc(environment || "local run")}</td><td class="num">${group.filter((row) => row.status === "passed" && !row.everFailed).length}</td><td class="num">${group.filter((row) => row.everFailed).length}</td></tr>`
		)
		.join("\n")
	return `<h2>Runs</h2>
<table><tr><th>Environment</th><th>Passed</th><th>Failed</th></tr>
${body}</table>`
}

function filesTable(rows: Row[]) {
	const groups = new Map<
		string,
		{ failed: number; other: number; passed: number }
	>()
	for (const row of rows) {
		const entry = groups.get(row.file) ?? { passed: 0, failed: 0, other: 0 }
		if (row.status === "passed" && !row.everFailed) entry.passed += 1
		else if (row.everFailed) entry.failed += 1
		else entry.other += 1
		void groups.set(row.file, entry)
	}
	const cells = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))
	const body = cells
		.map(
			([file, n]) =>
				`<tr><td>${esc(file)}</td><td class="num">${n.passed}</td><td class="num">${n.failed}</td><td class="num">${n.other}</td></tr>`
		)
		.join("\n")
	return `<h2>Files</h2>
<table><tr><th>File</th><th>Passed</th><th>Failed</th><th>Other</th></tr>
${body}</table>`
}

function card(row: Row, kind: string, inline: Inliner) {
	const shots: string[] = []
	const otherFiles: string[] = []
	for (const attachment of row.media) {
		if (!attachment.path) continue
		const src = inline.dataUrl(attachment.path)
		if (src) {
			void shots.push(
				`<figure><img src="${src}" alt="${esc(attachment.name)}"><figcaption>${esc(attachment.name)}</figcaption></figure>`
			)
		} else {
			void otherFiles.push(
				`${attachment.name}: ${attachment.path.split(/[\\/]/).pop()}`
			)
		}
	}

	const errorText = clean(row.error?.message ?? row.error?.stack)
	return `<div class="card ${kind === "Failed" ? "fail" : "flaky"}">
<h3>${esc(row.title)}</h3>
<p class="meta">${esc(row.project)}${row.environment ? ` · ${esc(row.environment)}` : ""} · ${kind} · ${esc(`${row.file}:${row.line}`)} · ${row.duration}ms${row.attempts > 1 ? ` · ${row.attempts} attempts` : ""}</p>
${errorText ? `<pre>${esc(errorText)}</pre>` : `<pre>${esc(row.status)}</pre>`}
${shots.length !== 0 ? `<div class="shots">${shots.join("")}</div>` : ""}
${otherFiles.length !== 0 ? `<p class="meta">${esc(otherFiles.join(" · "))}</p>` : ""}
</div>`
}

function passedList(rows: Row[]) {
	if (rows.length === 0) return ""
	const items = rows
		.map(
			(row) =>
				`<li><span class="ok">ok</span> ${esc(row.title)} <em>(${esc(row.project)})</em></li>`
		)
		.join("")
	return `<details><summary>${rows.length} passing test(s)</summary><ul class="passed">${items}</ul></details>`
}

// Reads a screenshot once and turns it into a data: URL so the picture survives
// inside a single HTML file.
class Inliner {
	spent = 0
	used = 0
	#cache = new Map<string, string>()

	dataUrl(file: string) {
		const cached = this.#cache.get(file)
		if (cached !== undefined) return cached
		const mime = imageTypes.get(path.extname(file).toLowerCase())
		if (!mime) return ""
		let size: number
		try {
			size = statSync(file).size
		} catch {
			return ""
		}
		if (size === 0 || size > maxImageBytes || this.spent + size > imageBudget)
			return ""
		try {
			const base64 = readFileSync(file).toString("base64")
			if (!base64) return ""
			const url = `data:${mime};base64,${base64}`
			void this.#cache.set(file, url)
			this.used += 1
			this.spent += size
			return url
		} catch {
			return ""
		}
	}
}
