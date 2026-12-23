import ReactRelay from "react-relay"
import { createContext as createMiddlewareContext } from "react-router"
import RelayRuntime, {
	type Disposable,
	type MutationConfig,
	type MutationParameters,
	type OperationType,
} from "relay-runtime"

import { onAbortNavigationSignal } from "../abort-signal-middleware"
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

export type NodeAndQueryFragment<T extends RelayRuntime.OperationType> =
	readonly [
		gqlQuery: ReactRelay.GraphQLTaggedNode,
		preloadedQuery: PreloadedQuery<T>,
	]

/**
 * Sending the same route query again, for a page the component asks for later.
 */
export type LoadPage<T extends RelayRuntime.OperationType> = ReturnType<
	typeof useQueryLoader_<T>
>[1]

/**
 * The route's first page, handed to the component as a slot it can ask again
 * for: `loadPage` sends the same query with new variables, and the same
 * `usePreloadedQuery` then reads that answer. Because the slot starts with
 * the page the loader already fetched, it is never empty, so the first page
 * needs no conditional hook.
 */
export function useQueryLoader<T extends RelayRuntime.OperationType>(
	query: ReactRelay.GraphQLTaggedNode,
	initialQuery: NodeAndQueryFragment<T>
): readonly [
	answer: NodeAndQueryFragment<T>,
	loadPage: LoadPage<T>,
	disposePage: ReturnType<typeof useQueryLoader_<T>>[2],
] {
	const [queryRef, loadQuery, disposeQuery] = useQueryLoader_<T>(
		query,
		initialQuery[1]
	)

	if (queryRef == null) {
		throw new TypeError("Relay dropped the page the loader started with.")
	}

	return [
		[query, queryRef] satisfies NodeAndQueryFragment<T>,
		loadQuery,
		disposeQuery,
	] as const
}

type LoadQuery = <T extends RelayRuntime.OperationType>(
	query: ReactRelay.GraphQLTaggedNode,
	...args: Shift<Shift<Parameters<typeof loadQuery_<T>>>>
) => NodeAndQueryFragment<T>

export const loadQuery = createMiddlewareContext<LoadQuery>()

export const loadQueryMiddleware: Route.MiddlewareFunction = (
	{ context },
	next
) => {
	context.set(loadQuery, (query, ...args) => {
		const signal = context.get(onAbortNavigationSignal)
		if (signal.aborted) {
			throw signal.reason
		}
		const queryRef = loadQuery_(environment, query, ...args)
		signal.addEventListener(
			"abort",
			() => {
				queryRef.dispose()
			},
			{ once: true }
		)
		return [query, queryRef]
	})

	return next()
}

export function usePreloadedQuery<T extends OperationType>(
	nodeAndQuery: NodeAndQueryFragment<T>,
	options?: { UNSTABLE_renderPolicy?: RelayRuntime.RenderPolicy | undefined }
) {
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
