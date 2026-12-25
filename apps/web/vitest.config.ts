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

// `~/lib/paraglide` re-exports `~/paraglide/messages.js`, generated on demand
// by paraglide's vite plugin in the app's vite.config.ts, which the test
// project does not load; the generated output is not committed either. Unit
// tests only need `m` to resolve message keys to themselves.
const paraglideModule = fileURLToPath(
	new URL("./app/lib/paraglide.ts", import.meta.url)
).replaceAll("\\", "/")

const stubParaglide = (): Plugin => ({
	name: "stub-paraglide",
	resolveId(id) {
		// The `~` alias may or may not rewrite the id before this plugin.
		return id === "~/lib/paraglide"
			|| id.replaceAll("\\", "/") === paraglideModule
			? "\0virtual:paraglide-stub"
			: null
	},
	load(id) {
		return id === "\0virtual:paraglide-stub"
			|| id.replaceAll("\\", "/") === paraglideModule
			? "export const m = new Proxy({}, { get: (_t, key) => () => String(key) })"
			: null
	},
})

const config: UserWorkspaceConfig = defineProject({
	// The `~` alias is normally provided by the reactRouter vite plugin.
	resolve: { alias: { "~": fileURLToPath(new URL("./app", import.meta.url)) } },
	plugins: [stubIcons(), stubParaglide()],
	test: { exclude: ["**/node_modules/**", "**/.git/**", "./tests/**"] },
})

export default config
