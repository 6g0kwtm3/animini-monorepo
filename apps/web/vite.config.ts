import { precompile } from "@ark/aot/unplugin"
import { paraglideVitePlugin as paraglide } from "@inlang/paraglide-js"
import { reactRouter } from "@react-router/dev/vite"
import { sentryReactRouter as sentry } from "@sentry/react-router/vite"
import tailwindcss from "@tailwindcss/vite"
import path from "path"
import webpackStatsPlugin from "rollup-plugin-webpack-stats"
import icons from "unplugin-icons/vite"
import macros from "unplugin-macros/vite"
import relay from "unplugin-relay/vite"
import { defineConfig, type Plugin, type ResolvedConfig } from "vite"
import inspect from "vite-plugin-inspect"

import { transform } from "oxc-transform-react"
import type { Options, ReactCompilerOptions } from "@vitejs/plugin-react"

import relayConfig from "./relay.config.json" with { type: "json" }

const fixRelayImportTypeSyntax = (): Plugin => {
	return {
		name: "fix-relay-import-type-syntax",
		transform(code, id) {
			if (id.endsWith(".graphql.ts")) {
				code = code.replace(
					`import { FeatureFlags } from "../lib/resolvers/FeatureFlags"`,
					``
				)
				return { code, map: null }
			}
		},
	}
}

export default defineConfig((config) => {
	if (relayConfig.language !== "typescript") {
		throw new Error(`relayConfig.language !== "typescript"`)
	}
	return {
		plugins: [
			fixRelayImportTypeSyntax(),
			webpackStatsPlugin(),
			inspect(),
			macros(),
			tailwindcss(),
			createReactCompilerPlugin(),
			paraglide({ project: "./project.inlang", outdir: "./app/paraglide" }),

			reactRouter(),
			precompile.vite(),

			icons({
				compiler: "jsx",
				jsx: "react",
				iconCustomizer(_collection, _icon, props) {
					props.width = "1em"
					props.height = "1em"
				},
			}),
			relay({
				language: relayConfig.language,
				eagerEsModules: relayConfig.eagerEsModules,
				artifactDirectory: path.resolve(relayConfig.artifactDirectory),
			}),
			sentry(
				{
					org: "animini",
					project: "javascript-react",
					authToken: process.env.SENTRY_AUTH_TOKEN,
					reactComponentAnnotation: { enabled: true },
				},
				config
			),
		],
		preview: { port: 3000, strictPort: true },
		server: { port: 3000, strictPort: true },
		build: {
			sourcemap: true,
			rolldownOptions: {
				output: {
					assetFileNames: "assets/[name].[hash][extname]",
					chunkFileNames: "assets/[name].[hash].js",
					entryFileNames: "assets/[name].[hash].js",
				},
			},
		},
		resolve: { tsconfigPaths: true },
		envPrefix: ["VITE_", "CF_", "NODE_"],
	}
})

function createReactCompilerPlugin({
	compilationMode,
	...compilerOptions
}: ReactCompilerOptions & Pick<Options, "jsxImportSource" | "jsxRuntime"> = {}): Plugin {
	const runtime =
		compilerOptions.target === "17" || compilerOptions.target === "18"
			? "react-compiler-runtime"
			: "react/compiler-runtime"
	let resolved: ResolvedConfig
	let sourcemap = true
	let jsxDevelopment = false

	return {
		name: "vite:react-compiler",
		enforce: "pre",
		config() {
			return { optimizeDeps: { include: [runtime] } }
		},
		configResolved(config) {
			resolved = config
			sourcemap = config.command !== "build" || !!config.build.sourcemap
			jsxDevelopment = !config.isProduction
		},
		transform: {
			filter: {
				id: { include: /\.[tj]sx?$/, exclude: [/\/node_modules\//, /~icons/] },
			},
			async handler(code, id) {
				const isClient = this.environment.config.consumer !== "server"
				const shouldCompile =
					isClient
					&& (compilationMode === "annotation"
						? /['"]use memo['"]/.test(code)
						: defaultCodeFilter.test(code))
				const filename = id.split("?")[0]
				if (!filename) {
					this.error(`Invalid id: ${id}`)
					return
				}

				const result = await transform(filename, code, {
					jsx: {
						runtime: compilerOptions.jsxRuntime,
						development: jsxDevelopment,
						importSource: compilerOptions.jsxImportSource,
						refresh: isClient && !resolved.isProduction,
					},
					reactCompiler: shouldCompile ? compilerOptions : false,
					sourcemap,
				})
				const diagnostics = result.errors.map(
					(error) =>
						`${error.message}${error.codeframe ? `\n${error.codeframe}` : ""}`
				)

				if (result.fatal) {
					this.error(diagnostics.join("\n\n") || "React Compiler transform failed.")
				}
				for (const diagnostic of diagnostics) {
					this.warn(diagnostic)
				}

				return { code: result.code, map: result.map }
			},
		},
	}
}

const defaultCodeFilter = /forwardRef|memo|\b(?:[A-Z]|use[A-Z0-9])/
