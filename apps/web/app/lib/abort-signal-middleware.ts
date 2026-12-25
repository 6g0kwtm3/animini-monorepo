import { useEffect } from "react"
import {
	createContext as createMiddlewareContext,
	matchPath,
	useMatches,
	useNavigation,
} from "react-router"

import type { Route } from "../+types/root"

export interface QueueEntry {
	controller: AbortController
	pattern: string
}

const queue = new Set<QueueEntry>()

export const onAbortNavigationSignal = createMiddlewareContext<AbortSignal>()

export const onAbortNavigationMiddleware: Route.MiddlewareFunction = (
	args,
	next
) => {
	const { context, request, pattern } = args
	const abortController = new AbortController()
	context.set(
		onAbortNavigationSignal,
		AbortSignal.any([request.signal, abortController.signal])
	)
	request.signal.addEventListener(
		"abort",
		() => {
			for (const entry of queue) {
				if (entry.controller === abortController) {
					void queue.delete(entry)
					break
				}
			}
		},
		{ once: true }
	)
	void queue.add({ controller: abortController, pattern })

	return next()
}

// An entry's queryRefs should be released once the route it loaded is gone:
// either a newer loader superseded it (same route pattern, newest wins) or the
// route unmounted (its pattern no longer matches any active match). Exported so
// the leak-check test can prove superseded/unmounted refs are still released -
// and that a still-mounted route's refs are not.
export function selectReleasableEntries(
	entries: readonly QueueEntry[],
	matches: readonly { pathname: string }[]
): QueueEntry[] {
	const newestByPattern = new Map<string, QueueEntry>()
	for (const entry of entries) {
		void newestByPattern.set(entry.pattern, entry)
	}
	return entries.filter(
		(entry) =>
			newestByPattern.get(entry.pattern) !== entry
			|| !matches.some((match) => matchPath(entry.pattern, match.pathname))
	)
}

export function useSetupOnAbortNavigation() {
	const navigation = useNavigation()
	const matches = useMatches()
	useEffect(() => {
		if (navigation.state === "idle") {
			// Releasing only superseded/unmounted entries is the fix. The old
			// heuristic aborted every controller but the newest once a navigation
			// went idle, disposing queryRefs that still-mounted routes (Nav, User)
			// were reading and collapsing media-list tab switches into the error
			// boundary on `Viewer.name`.
			for (const entry of selectReleasableEntries([...queue], matches)) {
				entry.controller.abort()
				void queue.delete(entry)
			}
		}
	}, [navigation.state, matches])
}
