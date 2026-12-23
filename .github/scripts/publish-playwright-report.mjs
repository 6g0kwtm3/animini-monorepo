// Publish the Playwright HTML report into the pull request's Artifacts tab.
// Run from the repository root:
//   node .github/scripts/publish-playwright-report.mjs <pull-request> [artifact-name]
import { execFileSync } from "node:child_process"
import { existsSync, globSync } from "node:fs"

const [pr, name = "verification-report"] = process.argv.slice(2)
const report = "apps/web/playwright-report"
const index = `${report}/index.html`

if (!pr) {
	console.error(
		"usage: publish-playwright-report.mjs <pull-request> [artifact-name]"
	)
	process.exit(1)
}

if (!existsSync(index)) {
	console.log(`No ${index}: these e2e tests did not run, nothing to publish.`)
	process.exit(0)
}

const media = /\.(png|jpe?g|webp|gif|svg|mp4|webm)$/i
const attached = globSync(`${report}/**/*`).filter((f) => media.test(f))

const args = [
	"pr-artifact",
	"publish",
	pr,
	"--name",
	name,
	"--body-file",
	index,
	"--type",
	"embedded_html",
]
for (const file of attached) args.push("--attach", file)

console.log(
	`Publishing ${index} as ${name} with ${attached.length} attachment(s).`
)
execFileSync("gh", args, { stdio: "inherit" })
