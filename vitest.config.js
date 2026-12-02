import { defineConfig, configDefaults } from "vitest/config"

export default defineConfig({
	test: {
		projects: ["apps/*", "packages/*"],
		globalSetup: "./vitest.setup.ts",
		mockReset: true,
		reporters: ["junit", ...configDefaults.reporters],
		outputFile: "./junit-report.xml",
	},
})
