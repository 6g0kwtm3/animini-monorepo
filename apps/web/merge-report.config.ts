// Config for `playwright merge-reports`, the CI step that turns one blob report
// per operating system into a single readable report.
//
//   pnpm exec playwright merge-reports --config=apps/web/merge-report.config.ts ./all-blob-reports
//
// It is deliberately not the test config: the merge tool needs an explicit
// `testDir` to disambiguate the tests root when the reports come from different
// operating systems, where the recorded file paths differ. See
// https://playwright.dev/docs/test-sharding#merge-reports-cli.
//
// Only reporters belong here — nothing runs again, so no browser, web server or
// fixtures are involved.
import { defineConfig } from "@playwright/test"

export default defineConfig({
	testDir: "./tests",
	reporter: [
		["html"],
		// The reporter resolves this output path against the directory the merge
		// runs from, which is the repository root, and the publish script below
		// reads the same path. See apps/web/tests/reporters/staticHtml.ts.
		[
			"./tests/reporters/staticHtml.ts",
			{ outputFile: "apps/web/test-results/e2e-report.html" },
		],
	],
})
