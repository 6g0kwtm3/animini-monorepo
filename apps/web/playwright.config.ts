import { defineConfig, devices } from "@playwright/test"

import { serverUrl } from "./tests/serverUrl"

import type { Fixtures, WorkerFixtures } from "./tests/fixtures"

/** See https://playwright.dev/docs/test-configuration. */
export default defineConfig<Fixtures & WorkerFixtures>({
	testDir: "./tests",
	timeout: 60000,
	expect: { timeout: 10000 },
	workers: process.env.CI ? 4 : undefined,
	/* Run tests in files in parallel */
	fullyParallel: true,
	/* Fail the build on CI if you accidentally left test.only in the source code. */
	forbidOnly: !!process.env.CI,
	/* Opt out of parallel tests on CI. */
	// workers: process.env.CI ? 1 : undefined,
	/* Reporter to use. See https://playwright.dev/docs/test-reporters */
	/* On CI each run writes a blob report instead of a readable one: CI runs the
	   same suite once per operating system, and only `playwright merge-reports`
	   can combine those runs into one report. See apps/web/merge-report.config.ts
	   and the merge-e2e-reports job in .github/workflows/deploy.yml. */
	reporter: process.env.CI
		? [
				["github"],
				["junit", { outputFile: "junit-report.xml" }],
				[
					"blob",
					{
						outputDir: "blob-report",
						/* Name the blob after the environment, not after the command
						   hash: the hash is the same on every operating system, and
						   the merge job downloads all blobs into one folder, where
						   equal names overwrite each other and whole runs vanish
						   from the merged report. */
						fileName: `report-${(
							process.env.CI_ENVIRONMENT_NAME ?? "local"
						).replace(/^@/, "")}.zip`,
					},
				],
			]
		: "dot",
	/* The environment name the blob report carries, and the merge tool later reads
	   back, so the merged report can tell the Linux, macOS and Windows runs apart.
	   Every tag has to start with "@"; the workflow sets this variable. */
	tag: process.env.CI_ENVIRONMENT_NAME,
	/* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
	use: {
		/* Base URL to use in actions like `await page.goto('/')`. */
		baseURL: serverUrl,

		/* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
		trace: "on-first-retry",
		screenshot: "only-on-failure",
		video: "retain-on-failure",
	},

	/* Configure projects for major browsers. Each project name is the same on
	   every operating system, which is what lets the merged report line them up. */
	projects: [
		// {
		//   name: 'chromium',
		//   use: { ...devices['Desktop Chrome'] },
		// },

		// {
		//   name: 'firefox',
		//   use: { ...devices['Desktop Firefox'] },
		// },

		// {
		//   name: 'webkit',
		//   use: { ...devices['Desktop Safari'] },
		// },

		{ name: "electron", use: { isElectron: true }, ignoreSnapshots: true },

		/* Test against mobile viewports. */
		{
			name: "web-mobile-chrome",
			use: { ...devices["Pixel 5"] },
			// dependencies: ["setup"],
		},
		{
			name: "web-mobile-webkit",
			use: { ...devices["iPhone 12"] },
			ignoreSnapshots: true,
			// dependencies: ["setup"],
		},

		/* Test against branded browsers. */
		// {
		//   name: 'Microsoft Edge',
		//   use: { ...devices['Desktop Edge'], channel: 'msedge' },
		// },
		// {
		//   name: 'Google Chrome',
		//   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
		// },
	],

	/* Run your local dev server before starting the tests */
	webServer: {
		command: "pnpm exec turbo --filter=@animedes/web start",
		url: "http://localhost:3000",
		reuseExistingServer: !process.env.CI,
	},
})
