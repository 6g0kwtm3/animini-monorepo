import { describe, expect, it } from "vitest"

import { matches, matchesGroup, parseQuery, type MatchableMedia } from "./query"

const media = (overrides: Partial<MatchableMedia> = {}): MatchableMedia => ({
	matchStaff: null,
	synonyms: null,
	tags: null,
	title: null,
	...overrides,
})

const title = (userPreferred: string): MatchableMedia["title"] => ({
	userPreferred,
	native: null,
	english: null,
	romaji: null,
})

const item = media({
	title: {
		userPreferred: "Cowboy Bebop",
		native: "カウボーイビバップ",
		english: "Cowboy Bebop",
		romaji: "Kaubōi Bibappu",
	},
	synonyms: ["Inuyashiki Bikkuritchi"],
	tags: [{ name: "Space Western" }, { name: "Sci-Fi" }],
	matchStaff: {
		edges: [
			{
				node: {
					name: {
						userPreferred: "Shinichirō Watanabe",
						full: "Shinichirō Watanabe",
						native: "渡辺 慎一郎",
					},
				},
			},
		],
	},
})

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

	it("does not match description (the fragment never selects it)", () => {
		const withDescription = {
			...item,
			description: "An anime about time travel",
		}
		expect(
			matches(withDescription, parseQuery("an anime about time travel"))
		).toBe(false)
	})

	it("never matches reserved qualified terms (fail-closed)", () => {
		expect(matches(item, parseQuery("tag:space"))).toBe(false)
		expect(matches(item, parseQuery("title:cowboy"))).toBe(false)
		expect(matches(item, parseQuery("staff:watanabe"))).toBe(false)
		expect(matches(item, parseQuery("bebop tag:space"))).toBe(false)
		expect(matches(item, parseQuery("tag:"))).toBe(false)
	})

	it("reads staff names from the matchStaff connection, skipping empty edges", () => {
		const withStaff = media({
			matchStaff: {
				edges: [
					{
						node: {
							name: {
								userPreferred: "Shinichirō Watanabe",
								full: "Shinichirō Watanabe",
								native: null,
							},
						},
					},
					{ node: null },
					null,
				],
			},
		})
		expect(matches(withStaff, parseQuery("watanabe"))).toBe(true)
		expect(matches(withStaff, parseQuery("shinichirō"))).toBe(true)
		expect(matches(withStaff, parseQuery("spike"))).toBe(false)
	})

	it("matches an item with no fields only negated terms", () => {
		const empty = media()
		expect(matches(empty, parseQuery("foo"))).toBe(false)
		expect(matches(empty, parseQuery("-foo"))).toBe(true)
		expect(matches(empty, parseQuery(""))).toBe(true)
	})
})

void describe("matchesGroup", () => {
	const other = media({ title: title("Dragon Ball") })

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
				[media({ title: title("space") }), media({ title: title("western") })],
				parseQuery('"space western"')
			)
		).toBe(false)
	})

	it("fails closed on reserved qualified terms", () => {
		expect(matchesGroup([item, other], parseQuery("tag:space"))).toBe(false)
	})

	it("matches an empty group only for empty or negated queries", () => {
		expect(matchesGroup([], parseQuery("foo"))).toBe(false)
		expect(matchesGroup([], parseQuery("-foo"))).toBe(true)
		expect(matchesGroup([], parseQuery(""))).toBe(true)
	})
})
