import { describe, expect, it } from "vitest"

import { getSuggestionContext } from "./suggestions"

import type { MatchableMedia } from "./query"
import type { Suggestion, SuggestionContext } from "./suggestions"

/**
 * Stands in for the loaded list entries (ANIMEDES-212): tags[].name and staff
 * names are the suggestion source, and validity is membership in this set.
 * Tag insertion order is deliberately unsorted so the alphabetical-order
 * assertions catch sort regressions; "Makoto Yamada" is loaded as a tag
 * (the case table's quoted multi-word case) and as a staff name.
 */
const entries: MatchableMedia[] = [
	{
		staff: [
			{ name: { userPreferred: "Makoto Yamada" } },
			{ name: { userPreferred: "Naoko Yamada" } },
		],
		tags: [
			{ name: "COMEDY" },
			{ name: "DRAMA" },
			{ name: "ACTION" },
			{ name: "ROMANCE" },
			{ name: "School" },
			{ name: "Isekai" },
			{ name: "Makoto Yamada" },
		],
	},
]

/** All loaded tags, alphabetical (ANIMEDES-215). */
const allTagLabels = [
	"ACTION",
	"COMEDY",
	"DRAMA",
	"Isekai",
	"Makoto Yamada",
	"ROMANCE",
	"School",
]

function values(
	key: "staff" | "tag",
	labels: string[],
	negated = false
): SuggestionContext {
	return {
		kind: "values",
		key,
		negated,
		suggestions: labels.map((label): Suggestion => ({
			insert: `"${label}"`,
			label,
		})),
	}
}

/**
 * The ANIMEDES-214 prototype case table — the acceptance basis for the
 * detector. Carets are written out explicitly (the prototype defaulted them
 * to end-of-input).
 */
const CASES: readonly {
	caret: number
	expects: SuggestionContext
	input: string
	note: string
}[] = [
	{
		caret: 4,
		expects: values("tag", allTagLabels),
		input: "tag:",
		note: "empty tag: prefix offers all loaded tags",
	},
	{
		caret: 7,
		expects: values("tag", ["COMEDY"]),
		input: "tag:COM",
		note: "tag:COM prefix-matches COMEDY",
	},
	{
		caret: 8,
		expects: values("tag", ["COMEDY"]),
		input: 'tag:"COM',
		note: 'unclosed tag:"COM is lenient — the value runs to the caret',
	},
	{
		caret: 12,
		expects: { kind: "negate", term: '-tag:"COMEDY"' },
		input: 'tag:"COMEDY"',
		note: "complete valid tag: term offers negation",
	},
	{
		caret: 13,
		expects: { kind: "unnegate", term: 'tag:"COMEDY"' },
		input: '-tag:"COMEDY"',
		note: "complete valid negated term offers undo",
	},
	{
		caret: 8,
		expects: values("tag", ["COMEDY"], true),
		input: "-tag:COM",
		note: "negated partial keeps the negated flag",
	},
	{
		caret: 11,
		expects: { kind: "unnegate", term: "tag:COMEDY" },
		input: "-tag:COMEDY",
		note: "negated bare complete term offers undo",
	},
	{
		caret: 11,
		expects: values("staff", ["Naoko Yamada"]),
		input: "staff:naoko",
		note: "staff:naoko matches case-insensitively",
	},
	{
		caret: 9,
		expects: { kind: "none" },
		input: "title:foo",
		note: "title: never offers values",
	},
	{
		caret: 11,
		expects: { kind: "negate", term: '-title:"foo"' },
		input: 'title:"foo"',
		note: "complete quoted title: term offers negation",
	},
	{
		caret: 1,
		expects: { kind: "keys" },
		input: "-",
		note: "bare - is an insertion position",
	},
	{
		caret: 4,
		expects: {
			kind: "qualify-phrase",
			suggestion: { insert: 'title:"foo"', label: 'title:"foo"' },
		},
		input: '"foo',
		note: 'bare unclosed quote qualifies as title:"foo"',
	},
	{
		caret: 6,
		expects: { kind: "keys" },
		input: "drama ",
		note: "caret past every term is insertion",
	},
	{
		caret: 5,
		expects: values("tag", ["COMEDY"]),
		input: "tag:COMEDY drama",
		note: "caret inside a term of a multi-term query picks that term",
	},
	{
		caret: 10,
		expects: { kind: "negate", term: '-tag:"COMEDY"' },
		input: "tag:COMEDY",
		note: "complete valid bare term offers negation",
	},
	{
		caret: 3,
		expects: values("tag", allTagLabels),
		input: "tag:COMEDY",
		note: "caret inside key text offers all loaded values (Q5)",
	},
	{
		caret: 12,
		expects: { kind: "negate", term: '-tag:"Makoto Yamada"' },
		input: 'tag:"Makoto Yamada"',
		note: "quoted multi-word value offers negation",
	},
]

void describe("getSuggestionContext — ANIMEDES-214 case table", () => {
	it.each(CASES)("$input @ $caret — $note", ({ caret, expects, input }) => {
		expect(getSuggestionContext(input, caret, entries)).toEqual(expects)
	})
})

void describe("getSuggestionContext — contract edges", () => {
	it("offers the keys list for an empty input", () => {
		expect(getSuggestionContext("", 0, entries)).toEqual({ kind: "keys" })
	})

	it("offers the keys list for a closed bare phrase — only unclosed quotes qualify", () => {
		expect(getSuggestionContext('"foo bar"', 9, entries)).toEqual({
			kind: "keys",
		})
	})

	it("qualifies a negated bare unclosed quote, dropping the negation", () => {
		expect(getSuggestionContext('-"foo', 5, entries)).toEqual({
			kind: "qualify-phrase",
			suggestion: { insert: 'title:"foo"', label: 'title:"foo"' },
		})
	})

	it("keeps the negated flag when the caret is inside negated key text (Q5)", () => {
		expect(getSuggestionContext("-tag:COM", 2, entries)).toEqual(
			values("tag", allTagLabels, true)
		)
	})

	it("treats a non-reserved key as a bare word", () => {
		expect(getSuggestionContext("genres:foo", 10, entries)).toEqual({
			kind: "keys",
		})
	})

	it("caps prefix suggestions at 10, alphabetical (ANIMEDES-215)", () => {
		const twelve = [
			"C",
			"A",
			"L",
			"F",
			"B",
			"K",
			"D",
			"J",
			"E",
			"H",
			"G",
			"I",
		].map((name) => ({ name }))
		expect(getSuggestionContext("tag:", 4, [{ tags: twelve }])).toEqual(
			values("tag", ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"])
		)
	})

	it("offers nothing for title: with the caret inside the key text", () => {
		expect(getSuggestionContext("title:foo", 2, entries)).toEqual({
			kind: "none",
		})
	})

	it("prefix-matches an unclosed quoted multi-word value up to the caret", () => {
		expect(getSuggestionContext('staff:"Naoko Yam', 16, entries)).toEqual(
			values("staff", ["Naoko Yamada"])
		)
	})

	it("matches values case-insensitively and keeps the typed spelling in the negation term", () => {
		expect(getSuggestionContext("tag:comedY", 10, entries)).toEqual({
			kind: "negate",
			term: '-tag:"comedY"',
		})
	})

	it("deduplicates repeated values across entries", () => {
		const dupes: MatchableMedia[] = [
			{ tags: [{ name: "COMEDY" }] },
			{ tags: [{ name: "COMEDY" }, { name: "DRAMA" }] },
		]
		expect(getSuggestionContext("tag:", 4, dupes)).toEqual(
			values("tag", ["COMEDY", "DRAMA"])
		)
	})

	it("reads staff names through a GraphQL connection (edges/nodes)", () => {
		const connected: MatchableMedia[] = [
			{
				staff: {
					edges: [{ node: { name: { full: "Naoko Yamada" } } }, { node: null }],
					nodes: [{ name: { full: "Makoto Yamada" } }, null],
				},
			},
		]
		expect(getSuggestionContext("staff:naoko", 11, connected)).toEqual(
			values("staff", ["Naoko Yamada"])
		)
		expect(getSuggestionContext("staff:makoto", 12, connected)).toEqual(
			values("staff", ["Makoto Yamada"])
		)
	})
})
