import { fileURLToPath } from "node:url"
import {
	defineProject,
	type Plugin,
	type UserWorkspaceConfig,
} from "vitest/config"

// `~icons/*` is a virtual module provided by unplugin-icons in the app's
// vite.config.ts, which the test project does not load. Unit tests only need
// the icons to render as inert elements.
const stubIcons = (): Plugin => ({
	name: "stub-icons",
	resolveId(id) {
		return id.startsWith("~icons/") ? "\0virtual:icon-stub" : null
	},
	load(id) {
		return id === "\0virtual:icon-stub"
			? "export default function IconStub() { return null }"
			: null
	},
})

const config: UserWorkspaceConfig = defineProject({
	// The `~` alias is normally provided by the reactRouter vite plugin.
	resolve: { alias: { "~": fileURLToPath(new URL("./app", import.meta.url)) } },
	plugins: [stubIcons()],
	test: { exclude: ["**/node_modules/**", "**/.git/**", "./tests/**"] },
})

export default config
