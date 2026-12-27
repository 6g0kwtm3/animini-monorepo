import { describe, expect, it } from "vitest"

import { matches, matchesGroup, parseQuery, scanTerms } from "./query"

const item = {
	description: "An anime about time travel",
	title: {
		userPreferred: "Cowboy Bebop",
		native: "カウボーイビバップ",
		english: "Cowboy Bebop",
		romaji: "Kaubōi Bibappu",
	},
	synonyms: ["Inuyashiki Bikkuritchi"],
	tags: [{ name: "Space Western" }, { name: "Sci-Fi" }],
	staff: [
		{
			name: {
				userPreferred: "Shinichirō Watanabe",
				full: "Shinichirō Watanabe",
				native: "渡辺 慎一郎",
			},
		},
	],
}

void describe("parseQuery", () => {
	it("returns no terms for an empty query", () => {
		expect(parseQuery("")).toEqual([])
		expect(parseQuery("   \n\t  ")).toEqual([])
	})

	it("parses a bare term", () => {
		expect(parseQuery("foo")).toEqual([
			{ negated: false, kind: "bare", value: "foo" },
		])
	})

	it("parses multiple bare terms separated by whitespace (AND)", () => {
		expect(parseQuery("foo bar")).toEqual([
			{ negated: false, kind: "bare", value: "foo" },
			{ negated: false, kind: "bare", value: "bar" },
		])
	})

	it("parses a negative bare term", () => {
		expect(parseQuery("-foo")).toEqual([
			{ negated: true, kind: "bare", value: "foo" },
		])
	})

	it("parses a quoted phrase, preserving the literal space", () => {
		expect(parseQuery('"foo bar"')).toEqual([
			{ negated: false, kind: "phrase", value: "foo bar" },
		])
	})

	it("parses a negative quoted phrase", () => {
		expect(parseQuery('-"foo bar"')).toEqual([
			{ negated: true, kind: "phrase", value: "foo bar" },
		])
	})

	it("parses combined terms in any order", () => {
		expect(parseQuery('"foo bar" -"baz bar" baz')).toEqual([
			{ negated: false, kind: "phrase", value: "foo bar" },
			{ negated: true, kind: "phrase", value: "baz bar" },
			{ negated: false, kind: "bare", value: "baz" },
		])
	})

	it("lets an unclosed quote run to end-of-string", () => {
		expect(parseQuery('"foo bar')).toEqual([
			{ negated: false, kind: "phrase", value: "foo bar" },
		])
	})

	it("treats a quote inside a quoted term as the closing quote", () => {
		expect(parseQuery('"foo" "bar"')).toEqual([
			{ negated: false, kind: "phrase", value: "foo" },
			{ negated: false, kind: "phrase", value: "bar" },
		])
	})

	it("parses a bare word containing a colon as bare", () => {
		expect(parseQuery("foo:bar")).toEqual([
			{ negated: false, kind: "bare", value: "foo:bar" },
		])
	})

	it("parses a negative bare word containing a colon as negated bare", () => {
		expect(parseQuery("-foo:bar")).toEqual([
			{ negated: true, kind: "bare", value: "foo:bar" },
		])
	})

	it("parses a bare word containing a colon as negative bare when quoted ('-' stays inside)", () => {
		expect(parseQuery('"-foo:bar"')).toEqual([
			{ negated: false, kind: "phrase", value: "-foo:bar" },
		])
	})

	it("treats a standalone '-' as a bare word", () => {
		expect(parseQuery("-")).toEqual([
			{ negated: false, kind: "bare", value: "-" },
		])
		expect(parseQuery("foo -")).toEqual([
			{ negated: false, kind: "bare", value: "foo" },
			{ negated: false, kind: "bare", value: "-" },
		])
	})

	it("parses reserved qualified terms (parse-recognized, not matched)", () => {
		expect(parseQuery("title:foo")).toEqual([
			{ negated: false, kind: "qualified", key: "title", value: "foo" },
		])
		expect(parseQuery("tag:foo")).toEqual([
			{ negated: false, kind: "qualified", key: "tag", value: "foo" },
		])
		expect(parseQuery("staff:foo")).toEqual([
			{ negated: false, kind: "qualified", key: "staff", value: "foo" },
		])
	})

	it("parses a negated qualified term (- prefix negates the whole term)", () => {
		expect(parseQuery("-tag:foo")).toEqual([
			{ negated: true, kind: "qualified", key: "tag", value: "foo" },
		])
	})

	it("parses a quoted value inside a qualifier", () => {
		expect(parseQuery('title:"foo bar"')).toEqual([
			{ negated: false, kind: "qualified", key: "title", value: "foo bar" },
		])
		expect(parseQuery('-staff:"foo bar"')).toEqual([
			{ negated: true, kind: "qualified", key: "staff", value: "foo bar" },
		])
	})

	it("parses an empty qualified value", () => {
		expect(parseQuery("tag:")).toEqual([
			{ negated: false, kind: "qualified", key: "tag", value: "" },
		])
	})

	it("does not treat unreserved keys as qualified", () => {
		expect(parseQuery("genres:foo")).toEqual([
			{ negated: false, kind: "bare", value: "genres:foo" },
		])
	})

	it("separates terms with Unicode whitespace", () => {
		expect(parseQuery("foo\u00A0bar\u2003baz")).toEqual([
			{ negated: false, kind: "bare", value: "foo" },
			{ negated: false, kind: "bare", value: "bar" },
			{ negated: false, kind: "bare", value: "baz" },
		])
	})

	it("does not treat case-mismatched keys as reserved", () => {
		expect(parseQuery("Title:foo")).toEqual([
			{ negated: false, kind: "bare", value: "Title:foo" },
		])
	})
})

void describe("scanTerms", () => {
	it("records term spans, negation, and kind", () => {
		expect(scanTerms("foo -tag:bar")).toEqual([
			{
				closeQuote: -1,
				end: 3,
				kind: "bare",
				negated: false,
				openQuote: -1,
				start: 0,
				value: "foo",
				valueStart: 0,
			},
			{
				closeQuote: -1,
				end: 12,
				key: "tag",
				kind: "qualified",
				negated: true,
				openQuote: -1,
				start: 4,
				value: "bar",
				valueStart: 9,
			},
		])
	})

	it("records quote positions for a closed qualified phrase", () => {
		expect(scanTerms('tag:"foo bar"')).toEqual([
			{
				closeQuote: 12,
				end: 13,
				key: "tag",
				kind: "qualified",
				negated: false,
				openQuote: 4,
				start: 0,
				value: "foo bar",
				valueStart: 4,
			},
		])
	})

	it("marks an unclosed quote with closeQuote -1", () => {
		expect(scanTerms('tag:"foo')).toEqual([
			{
				closeQuote: -1,
				end: 8,
				key: "tag",
				kind: "qualified",
				negated: false,
				openQuote: 4,
				start: 0,
				value: "foo",
				valueStart: 4,
			},
		])
		expect(scanTerms('"foo')).toEqual([
			{
				closeQuote: -1,
				end: 4,
				kind: "phrase",
				negated: false,
				openQuote: 0,
				start: 0,
				value: "foo",
				valueStart: 0,
			},
		])
	})

	it("includes the - prefix in the term span", () => {
		expect(scanTerms('-tag:"foo"')).toEqual([
			{
				closeQuote: 9,
				end: 10,
				key: "tag",
				kind: "qualified",
				negated: true,
				openQuote: 5,
				start: 0,
				value: "foo",
				valueStart: 5,
			},
		])
	})
})

void describe("matches", () => {
	it("matches everything for an empty query", () => {
		expect(matches(item, [])).toBe(true)
	})

	it("requires all bare terms (AND)", () => {
		expect(matches(item, parseQuery("bebop"))).toBe(true)
		expect(matches(item, parseQuery("bebop space"))).toBe(true)
		expect(matches(item, parseQuery("bebop dragon"))).toBe(false)
	})

	it("matches case-insensitively across the match set", () => {
		expect(matches(item, parseQuery("COWBOY"))).toBe(true)
		expect(matches(item, parseQuery("sci-fi"))).toBe(true)
		expect(matches(item, parseQuery("watanabe"))).toBe(true)
		expect(matches(item, parseQuery("inuyashiki"))).toBe(true)
		expect(matches(item, parseQuery("カウボーイ"))).toBe(true)
	})

	it("excludes terms negated with -", () => {
		expect(matches(item, parseQuery("bebop -sci-fi"))).toBe(false)
		expect(matches(item, parseQuery("bebop -dragon"))).toBe(true)
	})

	it("requires quoted phrases as literal phrases within a single field", () => {
		expect(matches(item, parseQuery('"space western"'))).toBe(true)
		expect(matches(item, parseQuery('"space sci-fi"'))).toBe(false)
		expect(matches(item, parseQuery('"cowboy bebop"'))).toBe(true)
	})

	it("excludes negated quoted phrases", () => {
		expect(matches(item, parseQuery('"space western" -"space western"'))).toBe(
			false
		)
		expect(matches(item, parseQuery('"space western" -"space dragon"'))).toBe(
			true
		)
	})

	it("matches the native staff name", () => {
		expect(matches(item, parseQuery("渡辺"))).toBe(true)
	})

	it("does not match description (not part of the match set)", () => {
		// the fixture carries description text containing this query — it must
		// still not match, or the assertion would pass for the wrong reason
		expect(matches(item, parseQuery("an anime about time travel"))).toBe(false)
	})

	it("accepts staff as a GraphQL connection (edges/nodes)", () => {
		const withConnection = {
			title: item.title,
			staff: {
				edges: [
					{ node: { name: { full: "Shinichirō Watanabe" } } },
					{ node: null },
					null,
				],
			},
		}
		expect(matches(withConnection, parseQuery("watanabe"))).toBe(true)
		expect(matches(withConnection, parseQuery("shinichirō"))).toBe(true)

		const withNodes = {
			title: item.title,
			staff: { nodes: [{ name: { full: "Shinichirō Watanabe" } }] },
		}
		expect(matches(withNodes, parseQuery("watanabe"))).toBe(true)
	})

	it("matches an item with no fields only negated terms", () => {
		const empty = { title: null, synonyms: null, tags: null, staff: null }
		expect(matches(empty, parseQuery("foo"))).toBe(false)
		expect(matches(empty, parseQuery("-foo"))).toBe(true)
		expect(matches(empty, parseQuery(""))).toBe(true)
	})
})

void describe("matchesGroup", () => {
	const other = { title: { userPreferred: "Dragon Ball" } }

	it("matches when any member satisfies every positive term", () => {
		expect(matchesGroup([item, other], parseQuery("bebop"))).toBe(true)
		expect(matchesGroup([item, other], parseQuery("dragon"))).toBe(true)
		expect(matchesGroup([item, other], parseQuery("bebop dragon"))).toBe(true)
		expect(matchesGroup([item], parseQuery("dragon"))).toBe(false)
	})

	it("rejects the group when any member contains a negated term", () => {
		expect(matchesGroup([item, other], parseQuery("-sci-fi"))).toBe(false)
		expect(matchesGroup([item, other], parseQuery("-dragon"))).toBe(false)
		expect(matchesGroup([other], parseQuery("-sci-fi"))).toBe(true)
	})

	it("keeps phrase terms within a single member", () => {
		expect(matchesGroup([item, other], parseQuery('"space western"'))).toBe(
			true
		)
		expect(
			matchesGroup(
				[
					{ title: { userPreferred: "space" } },
					{ title: { userPreferred: "western" } },
				],
				parseQuery('"space western"')
			)
		).toBe(false)
	})

	it("matches an empty group only for empty or negated queries", () => {
		expect(matchesGroup([], parseQuery("foo"))).toBe(false)
		expect(matchesGroup([], parseQuery("-foo"))).toBe(true)
		expect(matchesGroup([], parseQuery(""))).toBe(true)
	})
})

void describe("qualified terms", () => {
	/**
	 * Mirrors the contract's worked example (ANIMEDES-220 verification): a
	 * COMEDY-tagged title directed by Naoko Yamada. Used to confirm a combined
	 * `tag:`/`staff:` query matches only entries satisfying both qualifiers.
	 */
	const yamada = {
		title: { userPreferred: "A Silent Voice" },
		tags: [{ name: "COMEDY" }, { name: "DRAMA" }],
		staff: [{ name: { userPreferred: "Naoko Yamada" } }],
	}

	it("title: matches the title fields and excludes synonyms", () => {
		expect(matches(item, parseQuery("title:cowboy"))).toBe(true)
		expect(matches(item, parseQuery("title:bebop"))).toBe(true)
		expect(matches(item, parseQuery("title:カウボーイ"))).toBe(true)
		expect(matches(item, parseQuery("title:bibappu"))).toBe(true)
		// synonyms are matched by bare terms only — title: must NOT match them
		expect(matches(item, parseQuery("title:inuyashiki"))).toBe(false)
		expect(matches(item, parseQuery("inuyashiki"))).toBe(true)
	})

	it("tag: matches tags[].name only", () => {
		expect(matches(item, parseQuery("tag:space"))).toBe(true)
		expect(matches(item, parseQuery("tag:sci-fi"))).toBe(true)
		expect(matches(item, parseQuery("tag:western"))).toBe(true)
		expect(matches(item, parseQuery("tag:dragon"))).toBe(false)
		// scoped: title/staff/synonym values are not tags
		expect(matches(item, parseQuery("tag:cowboy"))).toBe(false)
		expect(matches(item, parseQuery("tag:watanabe"))).toBe(false)
		expect(matches(item, parseQuery("tag:inuyashiki"))).toBe(false)
	})

	it("staff: matches staff names only", () => {
		expect(matches(item, parseQuery("staff:watanabe"))).toBe(true)
		expect(matches(item, parseQuery("staff:shinichirō"))).toBe(true)
		expect(matches(item, parseQuery("staff:渡辺"))).toBe(true)
		expect(matches(item, parseQuery("staff:dragon"))).toBe(false)
		// scoped: title/tag values are not staff names
		expect(matches(item, parseQuery("staff:cowboy"))).toBe(false)
		expect(matches(item, parseQuery("staff:space"))).toBe(false)
	})

	it("matches qualified values case-insensitively", () => {
		expect(matches(item, parseQuery("tag:SPACE"))).toBe(true)
		expect(matches(item, parseQuery("staff:WATANABE"))).toBe(true)
		expect(matches(item, parseQuery("title:COWBOY"))).toBe(true)
	})

	it("negates a qualified term with the - prefix", () => {
		expect(matches(item, parseQuery("-tag:space"))).toBe(false)
		expect(matches(item, parseQuery("-tag:dragon"))).toBe(true)
		expect(matches(item, parseQuery("-title:cowboy"))).toBe(false)
		expect(matches(item, parseQuery("-title:dragon"))).toBe(true)
		expect(matches(item, parseQuery("-staff:watanabe"))).toBe(false)
		expect(matches(item, parseQuery("-staff:dragon"))).toBe(true)
	})

	it("treats a quoted qualified value as a literal substring", () => {
		expect(matches(item, parseQuery('tag:"space western"'))).toBe(true)
		expect(matches(item, parseQuery('tag:"space sci-fi"'))).toBe(false)
		expect(matches(item, parseQuery('staff:"watanabe"'))).toBe(true)
		expect(matches(item, parseQuery('title:"cowboy bebop"'))).toBe(true)
	})

	it("combines qualified terms with bare terms (AND)", () => {
		expect(matches(item, parseQuery("bebop tag:space"))).toBe(true)
		expect(matches(item, parseQuery("bebop tag:dragon"))).toBe(false)
		expect(matches(item, parseQuery("-tag:dragon bebop"))).toBe(true)
		expect(matches(item, parseQuery("title:cowboy -tag:sci-fi"))).toBe(false)
	})

	it("matches a combined tag:/staff: query only when both qualifiers hold", () => {
		// the worked example from the contract
		expect(matches(yamada, parseQuery('tag:COMEDY staff:"Naoko Yamada"'))).toBe(
			true
		)
		// COMEDY present, but the staff qualifier misses
		const comedyOnly = { tags: [{ name: "COMEDY" }] }
		expect(
			matches(comedyOnly, parseQuery('tag:COMEDY staff:"Naoko Yamada"'))
		).toBe(false)
		// staff present, but the tag qualifier misses
		const yamadaOnly = { staff: [{ name: { userPreferred: "Naoko Yamada" } }] }
		expect(
			matches(yamadaOnly, parseQuery('tag:COMEDY staff:"Naoko Yamada"'))
		).toBe(false)
	})

	it("matches an item with no fields only for negated qualified terms", () => {
		const empty = { title: null, synonyms: null, tags: null, staff: null }
		expect(matches(empty, parseQuery("tag:foo"))).toBe(false)
		expect(matches(empty, parseQuery("-tag:foo"))).toBe(true)
		expect(matches(empty, parseQuery("title:foo"))).toBe(false)
		expect(matches(empty, parseQuery("staff:foo"))).toBe(false)
	})

	it("an empty qualified value is the empty substring: matches any value for the key", () => {
		expect(matches(item, parseQuery("tag:"))).toBe(true)
		expect(matches(item, parseQuery("-tag:"))).toBe(false)
		expect(matches({ tags: null }, parseQuery("tag:"))).toBe(false)
		expect(matches({ tags: null }, parseQuery("-tag:"))).toBe(true)
	})

	it("pools qualified terms across a group's members", () => {
		const dragonBall = { title: { userPreferred: "Dragon Ball" } }
		expect(matchesGroup([item, dragonBall], parseQuery("tag:space"))).toBe(true)
		expect(matchesGroup([item, dragonBall], parseQuery("tag:dragon"))).toBe(
			false
		)
		// negated: any member holding the tag rejects the group
		expect(matchesGroup([item, dragonBall], parseQuery("-tag:space"))).toBe(
			false
		)
		expect(matchesGroup([dragonBall], parseQuery("-tag:space"))).toBe(true)
	})
})
