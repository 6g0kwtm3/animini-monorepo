import ReactRelay from "react-relay"
import { createContext as createMiddlewareContext } from "react-router"
import RelayRuntime, {
	type Disposable,
	type MutationConfig,
	type MutationParameters,
	type OperationType,
} from "relay-runtime"

import environment from "./environment"

import type { Route } from "../../+types/root"
import type { PreloadedQuery } from "react-relay"

export const { readFragment } = RelayRuntime

const {
	commitMutation: commitMutation_,
	fetchQuery: fetchQuery__,
	loadQuery: loadQuery_,
	commitLocalUpdate: commitLocalUpdate_,
	useQueryLoader: useQueryLoader_,
} = ReactRelay

export const { useFragment, RelayEnvironmentProvider } = ReactRelay
const { usePreloadedQuery: usePreloadedQuery_ } = ReactRelay
// oxlint-disable-next-line no-unused-vars
function useQueryLoader<T extends RelayRuntime.OperationType>(
	query: ReactRelay.GraphQLTaggedNode
) {
	const [queryRef, loadQuery, disposeQuery] = useQueryLoader_<T>(query)

	return [
		queryRef && ([query, queryRef] satisfies NodeAndQueryFragment<T>),
		loadQuery,
		disposeQuery,
	] as const
}

export type NodeAndQueryFragment<T extends RelayRuntime.OperationType> =
	readonly [
		gqlQuery: ReactRelay.GraphQLTaggedNode,
		preloadedQuery: PreloadedQuery<T>,
		dispose?: Stable<() => () => void>,
	]

type LoadQuery = <T extends RelayRuntime.OperationType>(
	query: ReactRelay.GraphQLTaggedNode,
	...args: Shift<Shift<Parameters<typeof loadQuery_<T>>>>
) => NodeAndQueryFragment<T>

export const loadQuery = createMiddlewareContext<LoadQuery>()

export const loadQueryMiddleware: Route.MiddlewareFunction = (
	{ context, request },
	next
) => {
	context.set(loadQuery, (query, ...args) => {
		const signal = request.signal
		if (signal.aborted) {
			throw signal.reason
		}
		const queryRef = loadQuery_(environment, query, ...args)
		signal.addEventListener("abort", () => {
			switch (status.kind) {
				case "Clearing":
				case "Disposed":
				case "Retaining":
					throw new Error("Invalid state while aborting", { cause: status })
				case "Initial":
					status = dispose()
			}
		})

		function dispose(): { kind: "Clearing"; timeout: NodeJS.Timeout } {
			return {
				kind: "Clearing",
				timeout: setTimeout(
					() => {
						queryRef.dispose()
						status = { kind: "Disposed" }
					},
					5 * 60 * 1000
				),
			}
		}
		let status:
			| { kind: "Clearing"; timeout: NodeJS.Timeout }
			| { kind: "Disposed" }
			| { kind: "Initial" }
			| { kind: "Retaining"; refCount: number } = { kind: "Initial" }

		return [
			query,
			queryRef,
			// The `Stable` brand is part of the `NodeAndQueryFragment` contract:
			// this closure captures per-request state (`status`, `queryRef`) and
			// cannot be hoisted to module scope; its lifetime is understood.
			// eslint-disable-next-line eslint-plugin-react-stable/require-top-level-argument
			stable(() => {
				switch (status.kind) {
					case "Disposed":
						throw new Error("Invalid state while retaining", { cause: status })
					case "Clearing":
						clearTimeout(status.timeout)
						status = { kind: "Retaining", refCount: 1 }
						break
					case "Initial":
						status = { kind: "Retaining", refCount: 1 }
						break
					case "Retaining":
						status.refCount++
						break
				}
				return () => {
					switch (status.kind) {
						case "Clearing":
						case "Disposed":
						case "Initial":
							throw new Error("Invalid state while disposing", {
								cause: status,
							})
						case "Retaining":
							if (--status.refCount === 0) {
								status = dispose()
							}
					}
				}
			}),
		]
	})

	return next()
}

import { stable, type Stable } from "@animedes/react-stable"
import { useEffect } from "react"

export function usePreloadedQuery<T extends OperationType>(
	nodeAndQuery: NodeAndQueryFragment<T>,
	options?: { UNSTABLE_renderPolicy?: RelayRuntime.RenderPolicy | undefined }
) {
	const retain = nodeAndQuery[2]
	useEffect(() => {
		if (retain) {
			return retain()
		}
	}, [retain])
	return usePreloadedQuery_(nodeAndQuery[0], nodeAndQuery[1], options)
}

export function commitLocalUpdate(
	...args: Shift<Parameters<typeof commitLocalUpdate_>>
): void {
	commitLocalUpdate_(environment, ...args)
}

function commitMutation<P extends MutationParameters>(
	...args: Shift<Parameters<typeof commitMutation_<P>>>
): Disposable {
	return commitMutation_<P>(environment, ...args)
}

export function mutation<P extends MutationParameters>(
	config: MutationConfig<P>
): Promise<P["response"]> {
	return new Promise<P["response"]>((resume, reject) => {
		void commitMutation<P>({
			...config,
			onCompleted: (value) => {
				resume(value)
			},
			onError: (error) => {
				reject(error)
			},
		})
	})
}

type Shift<T> = T extends [unknown, ...infer U] ? U : []

export function fetchQuery<O extends OperationType>(
	...args: Shift<Parameters<typeof fetchQuery__<O>>>
): Promise<O["response"] | undefined> {
	return fetchQuery__<O>(environment, ...args).toPromise()
}

export default environment
