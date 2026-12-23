// A Playwright reporter that writes a plain HTML report: no scripts, no
// stylesheet links, screenshots inlined as data URLs. GitHub previews pull
// request artifacts in a sandbox that only re-runs scripts found in <body>,
// blocks external scripts, and supports attachments only for Markdown artifacts,
// so a report meant to be read there has to carry everything itself.
//
// Configure it like any other reporter, see reporter in playwright.config.ts.
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import process from "node:process"

import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter"

const ansi = /\u001b\[[0-9;]*m/g

/** Largest screenshot to inline, and largest report overall, in bytes. */
const imageLimit = 1_200_000
const reportLimit = 6_000_000

export default class StaticHtmlReporter implements Reporter {
  #output: string
  #rows = new Map<string, Row>()

  constructor(options: { outputFile?: string } = {}) {
    this.#output = options.outputFile ?? "test-results/static-report.html"
  }

  onTestEnd(test: TestCase, result: TestResult) {
    // A retried test reports once per attempt; keep the newest attempt and
    // remember that it took more than one.
    const [project = "default", ...rest] = test.titlePath().filter((part) => part !== "")
    // The path is ["", project, file, describe titles…, title], so everything
    // after the file is the test's own name.
    const key = `${project}|${test.location.file}|${test.title}`
    const row = this.#rows.get(key)
    this.#rows.set(key, {
      project,
      title: rest.slice(1, -1).concat(test.title).join(" > "),
      file: relative(test.location.file),
      line: test.location.line,
      duration: result.duration,
      attempts: (row?.attempts ?? 0) + 1,
      status: result.status,
      error: result.error?.message,
      media: result.attachments,
    })
  }

  async onEnd(result: FullResult) {
    const rows = [...this.#rows.values()]
    const failed = rows.filter((r) => r.status === "failed")
    const flaky = rows.filter((r) => r.status === "flaky")
    const passed = rows.filter((r) => r.status === "passed")
    const skipped = rows.filter((r) => r.status === "skipped")

    const inlined = new Inliner()
    const parts = [
      head(),
      `<h1>Playwright e2e · ${statusLabel(result.status)}</h1>`,
      summary({ expected: passed.length, unexpected: failed.length, flaky: flaky.length, skipped: skipped.length }),
      filesTable(rows),
      ...failed.map((r) => card(r, "Failed", inlined)),
      ...flaky.map((r) => card(r, "Flaky, passed on a retry", inlined)),
      passedList(passed),
      `</body></html>`,
    ]

    mkdirSync(path.dirname(this.#output), { recursive: true })
    writeFileSync(this.#output, parts.join("\n"))
    process.stdout.write(`Static HTML report: ${this.#output} (${inlined.used} screenshots inlined)\n`)
  }

}

type Row = {
  project: string
  title: string
  file: string
  line: number
  duration: number
  attempts: number
  status: TestResult["status"]
  error: string | undefined
  media: TestResult["attachments"]
}

function head() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Playwright e2e report</title>
<style>
:root { color-scheme: light dark; --ink: #1f2328; --muted: #6b7280; --pass: #1a7f37; --fail: #b91c1c; --warn: #9a6700; --line: #d0d7de; --bg: #ffffff; --code: #f6f8fa; }
@media (prefers-color-scheme: dark) { :root { --ink: #e6edf3; --muted: #9198a1; --pass: #3fb950; --fail: #ff7b72; --warn: #d29922; --line: #3d444d; --bg: #0d1117; --code: #161b22; } }
body { margin: 0 auto; max-width: 1000px; padding: 24px 20px 48px; background: var(--bg); color: var(--ink); font: 15px/1.55 ui-sans-serif, system-ui, sans-serif; }
h1 { font-size: 19px; margin: 0 0 12px; }
h2 { font-size: 16px; margin: 28px 0 10px; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 18px; }
.chip { padding: 3px 10px; border: 1px solid var(--line); border-radius: 999px; font-size: 13px; }
.chip b { font-weight: 600; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { padding: 6px 9px; border-bottom: 1px solid var(--line); text-align: left; }
th { color: var(--muted); font-weight: 500; }
td.num { text-align: right; font-variant-numeric: tabular-nums; }
.card { margin: 14px 0; padding: 12px 14px; border: 1px solid var(--line); border-left: 4px solid var(--fail); border-radius: 6px; }
.card h3 { margin: 0 0 4px; font-size: 15px; }
.card .meta { color: var(--muted); font-size: 13px; margin: 0 0 10px; }
pre { margin: 10px 0; padding: 10px 12px; background: var(--code); border-radius: 6px; overflow-x: auto; font: 12.5px/1.5 ui-monospace, monospace; white-space: pre-wrap; }
.shots { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 12px; }
figure { margin: 0; }
img { max-width: 460px; width: 100%; border: 1px solid var(--line); border-radius: 6px; display: block; }
figcaption { color: var(--muted); font-size: 13px; }
details { margin-top: 26px; }
summary { cursor: pointer; font-weight: 500; }
ul.passed { margin: 10px 0 0; padding-left: 20px; color: var(--muted); font-size: 13.5px; }
.ok { color: var(--pass); }
</style>
<body>`
}

function statusLabel(status: FullResult["status"]) {
  return { passed: "all green", failed: "failures", interrupted: "interrupted", timedout: "timed out" }[status] ?? status
}

function summary(counts: { expected: number; unexpected: number; flaky: number; skipped: number }) {
  return `<div class="chips">
<span class="chip"><b>${counts.expected}</b> passed</span>
<span class="chip"><b>${counts.unexpected}</b> failed</span>
<span class="chip"><b>${counts.flaky}</b> flaky</span>
<span class="chip"><b>${counts.skipped}</b> skipped</span>
</div>`
}

function filesTable(rows: Row[]) {
  const byFile = new Map<string, { passed: number; failed: number; other: number }>()
  for (const row of rows) {
    const entry = byFile.get(row.file) ?? { passed: 0, failed: 0, other: 0 }
    if (row.status === "passed") entry.passed += 1
    else if (row.status === "failed") entry.failed += 1
    else entry.other += 1
    byFile.set(row.file, entry)
  }
  const cells = [...byFile.entries()].map(
    ([file, c]) =>
      `<tr><td>${esc(file)}</td><td class="num">${c.passed}</td><td class="num">${c.failed}</td><td class="num">${c.other}</td></tr>`
  )
  return `<h2>Files</h2>\n<table><tr><th>File</th><th>Passed</th><th>Failed</th><th>Other</th></tr>${cells.join("")}</table>`
}

function card(row: Row, label: string, inlined: Inliner) {
  const shots: string[] = []
  const files: string[] = []
  for (const attachment of row.media) {
    if (!attachment.path) continue
    const src = inlined.dataUrl(attachment.path)
    if (src) {
      shots.push(`<figure><img src="${src}" alt="${esc(attachment.name)}"><figcaption>${esc(attachment.name)}</figcaption></figure>`)
    } else {
      files.push(esc(`${attachment.name}: ${attachment.path.split(/[\\/]/).pop()}`))
    }
  }
  return `<div class="card">
<h3>${esc(row.title)}</h3>
<p class="meta">${esc(row.project)} · ${label} · ${esc(row.file)}:${row.line} · ${Math.round(row.duration)}ms${row.attempts > 1 ? ` · ${row.attempts} attempts` : ""}</p>
<pre>${esc(clean(row.error ?? "no error message"))}</pre>
${shots.length ? `<div class="shots">${shots.join("")}</div>` : ""}${files.length ? `<p class="meta">${files.join(" · ")}</p>` : ""}
</div>`
}

function passedList(passed: Row[]) {
  if (!passed.length) return ""
  const items = passed.map((r) => `<li><span class="ok">ok</span> ${esc(r.title)} <em>(${esc(r.project)})</em></li>`)
  return `<details><summary>${passed.length} passing tests</summary><ul class="passed">${items.join("")}</ul></details>`
}

class Inliner {
  #used = 0
  #bytes = 0

  get used() {
    return this.#used
  }

  dataUrl(file: string) {
    if (!file) return ""
    try {
      const size = statSync(file).size
      if (size > imageLimit || this.#bytes + size > reportLimit) return ""
      const type = path.extname(file).toLowerCase()
      const mime = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" }[type]
      if (!mime) return ""
      const body = readFileSync(file).toString("base64")
      this.#used += 1
      this.#bytes += size
      return `data:${mime};base64,${body}`
    } catch {
      return ""
    }
  }
}

function relative(file: string) {
  const rel = file.split(path.sep).join("/")
  const root = process.cwd().split(path.sep).join("/")
  return rel.startsWith(`${root}/`) ? rel.slice(root.length + 1) : file
}

function esc(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")
}

function clean(text: string) {
  return text.replace(ansi, "")
}
