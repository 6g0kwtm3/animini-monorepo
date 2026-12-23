// Publish the merged Playwright report into the pull request's Artifacts tab.
//
// The report comes from the custom reporter in apps/web/tests/reporters, which
// inlines screenshots, because GitHub previews an HTML artifact in a sandbox
// that only re-runs scripts found in <body> and supports attachments only for
// Markdown artifacts. See reporter in apps/web/merge-report.config.ts: the file
// is written by the merge job, so it already carries every operating system's
// results, tagged with the run environment.
//
// Run from the repository root:
//   node .github/scripts/publish-playwright-report.mjs <pull-request> [artifact-name]
import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"

const report = "apps/web/test-results/e2e-report.html"

const [pr, name = "verification-report"] = process.argv.slice(2)

if (!pr) {
	console.error(
		"usage: publish-playwright-report.mjs <pull-request> [artifact-name]"
	)
	process.exit(1)
}

if (!existsSync(report)) {
	console.log(`No ${report}: these e2e tests did not run, nothing to publish.`)
	process.exit(0)
}

const args = [
	"pr-artifact",
	"publish",
	pr,
	"--name",
	name,
	"--body-file",
	report,
	"--type",
	"embedded_html",
]

console.log(`Publishing ${report} as ${name}.`)
execFileSync("gh", args, { stdio: "inherit" })
