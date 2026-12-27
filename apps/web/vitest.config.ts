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

// `~/lib/paraglide` re-exports `~/paraglide/messages.js`, and entry
// components import `~/paraglide/messages` and `~/paraglide/runtime`
// directly — all generated on demand by paraglide's vite plugin in the
// app's vite.config.ts, which the test project does not load; the generated
// output is not committed either. Unit tests only need `m` to resolve
// message keys to themselves and inert locale helpers.
const isParaglideGenerated = (id: string): boolean => {
	const normalized = id.replaceAll("\\", "/")
	return (
		normalized === "~/lib/paraglide"
		|| normalized === "~/paraglide/messages"
		|| normalized === "~/paraglide/messages.js"
		|| normalized === "~/paraglide/runtime"
		|| normalized.endsWith("/app/lib/paraglide")
		|| normalized.endsWith("/app/lib/paraglide.ts")
		|| normalized.endsWith("/app/paraglide/messages")
		|| normalized.endsWith("/app/paraglide/messages.js")
		|| normalized.endsWith("/app/paraglide/runtime")
	)
}

const stubParaglide = (): Plugin => ({
	// `enforce: "pre"` so this sees the raw `~/lib/paraglide` id before the
	// `~` alias plugin short-circuits resolution to the real file.
	enforce: "pre",
	name: "stub-paraglide",
	resolveId(id) {
		// The `~` alias may or may not rewrite the id before this plugin.
		return isParaglideGenerated(id) ? "\0virtual:paraglide-stub" : null
	},
	load(id) {
		return id === "\0virtual:paraglide-stub"
			? "export const m = new Proxy({}, { get: (_t, key) => () => String(key) })\nexport const isLocale = (_value) => false\nexport const getLocale = () => 'en'"
			: null
	},
})

// `~/gql/*` holds relay-compiler artifacts, generated on demand by
// `pnpm relay` in the app's own tooling, which the test project does not run
// (the generated output is not committed). Unit tests only ever import these
// modules for their types, so an empty module resolves them without codegen.
// The `~` alias may or may not rewrite the id before this plugin, so match
// both spellings.
const stubRelayArtifacts = (): Plugin => ({
	// `enforce: "pre"` so this sees the raw `~/gql/*` id before the `~`
	// alias plugin short-circuits resolution.
	enforce: "pre",
	name: "stub-relay-artifacts",
	resolveId(id) {
		const normalized = id.replaceAll("\\", "/")
		return normalized.startsWith("~/gql/") || normalized.includes("/app/gql/")
			? "\0virtual:relay-artifact-stub"
			: null
	},
	load(id) {
		return id === "\0virtual:relay-artifact-stub" ? "export {}" : null
	},
})

const config: UserWorkspaceConfig = defineProject({
	// The `~` alias is normally provided by the reactRouter vite plugin.
	resolve: { alias: { "~": fileURLToPath(new URL("./app", import.meta.url)) } },
	plugins: [stubIcons(), stubParaglide(), stubRelayArtifacts()],
	test: { exclude: ["**/node_modules/**", "**/.git/**", "./tests/**"] },
})

export default config
