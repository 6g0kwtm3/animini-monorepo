import { describe, expect, it } from "vitest"

import {
	selectReleasableEntries,
	type QueueEntry,
} from "./abort-signal-middleware"

const USER_PATTERN = ":locale?/user/:userName"
const TAB_PATTERN = ":locale?/user/:userName/:typelist/:selected?"

function entry(pattern: string): QueueEntry {
	return { controller: new AbortController(), pattern }
}

void describe("selectReleasableEntries (leak check)", () => {
	it("releases a loader superseded by a newer one for the same route", () => {
		const mangaTab = entry(TAB_PATTERN)
		const animeTab = entry(TAB_PATTERN)
		const matches = [{ pathname: "/user/x/animelist" }]
		const releasable = selectReleasableEntries([mangaTab, animeTab], matches)
		expect(releasable).toHaveLength(1)
		expect(releasable[0]).toBe(mangaTab)
	})

	it("releases a loader whose route unmounted", () => {
		const userLoader = entry(USER_PATTERN)
		// Back on the feed: the /user/:userName route is gone.
		const releasable = selectReleasableEntries(
			[userLoader],
			[{ pathname: "/" }]
		)
		expect(releasable).toHaveLength(1)
		expect(releasable[0]).toBe(userLoader)
	})

	it("keeps the newest loader for a still-mounted route", () => {
		const userLoader = entry(USER_PATTERN)
		const releasable = selectReleasableEntries(
			[userLoader],
			[{ pathname: "/user/x" }]
		)
		expect(releasable).toHaveLength(0)
	})
})
