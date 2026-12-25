import { precompile } from "@ark/aot/unplugin"
import { paraglideVitePlugin as paraglide } from "@inlang/paraglide-js"
import { reactRouter } from "@react-router/dev/vite"
import { sentryReactRouter as sentry } from "@sentry/react-router/vite"
import tailwindcss from "@tailwindcss/vite"
import { transform, type ReactCompilerOptions } from "oxc-transform-react"
import path from "path"
import webpackStatsPlugin from "rollup-plugin-webpack-stats"
import icons from "unplugin-icons/vite"
import macros from "unplugin-macros/vite"
import relay from "unplugin-relay/vite"
import { defineConfig, type Plugin } from "vite"
import inspect from "vite-plugin-inspect"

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
					codeSplitting: { inlineChunks: { maxSize: 8 * 1024 } },
				},
			},
		},
		resolve: { tsconfigPaths: true },
		envPrefix: ["VITE_", "CF_", "NODE_"],
	}
})

function createReactCompilerPlugin(options: ReactCompilerOptions = {}): Plugin {
	const runtime =
		options.target === "17" || options.target === "18"
			? "react-compiler-runtime"
			: "react/compiler-runtime"
	let sourcemap = true
	let jsxDevelopment = false

	return {
		name: "vite:react-compiler",
		enforce: "pre",
		config() {
			return { optimizeDeps: { include: [runtime] } }
		},
		configResolved(resolved) {
			sourcemap = resolved.command !== "build" || !!resolved.build.sourcemap
			jsxDevelopment = !resolved.isProduction
		},
		transform: {
			filter: {
				id: {
					include: [/apps\/web\/app\/.*\.tsx$/, /components\/src\/.*\.tsx$/],
					exclude: [/~icons/],
				},
			},
			async handler(code, id) {
				const isClient = this.environment.config.consumer !== "server"
				const shouldCompile =
					isClient
					&& (options.compilationMode === "annotation"
						? /['"]use memo['"]/.test(code)
						: defaultCodeFilter.test(code))

				const filename = id.split("?")[0]
				if (!filename) return

				const result = await transform(filename, code, {
					jsx: { runtime: "automatic", development: jsxDevelopment },
					reactCompiler: shouldCompile ? options : false,
					sourcemap,
				})
				const diagnostics = result.errors.map(
					({ message, codeframe }) =>
						`${message}${codeframe ? `\n${codeframe}` : ""}`
				)

				if (result.fatal) {
					void this.error(
						diagnostics.join("\n\n") || "React Compiler transform failed."
					)
					return
				}
				for (const error of result.errors) {
					const severity: "Advice" | "Error" | "Warning" = error.severity
					switch (severity) {
						case "Advice":
							break
						case "Error":
							this.warn(
								`${error.message}${error.codeframe ? `\n${error.codeframe}` : ""}`
							)
							break
						case "Warning":
							break
					}
				}

				return { code: result.code, map: result.map }
			},
		},
	}
}

const defaultCodeFilter = /forwardRef|memo|\b(?:[A-Z]|use[A-Z0-9])/
