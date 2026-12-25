/**
 * Media list search query language — pure parser + matcher.
 *
 * Grammar (settled in ANIMEDES-196, reserved for ANIMEDES-198/199):
 *
 * - A query is a sequence of terms separated by whitespace (Unicode-aware).
 * - Each term is an optional `-` prefix followed by one of:
 *   - a quoted phrase `"..."` — first `"` opens, next `"` closes; no escapes;
 *     an unclosed quote runs to end-of-string.
 *   - a bare word — any run of non-whitespace.
 * - Reserved field-qualified syntax (`title:`, `tag:`, `staff:` — no
 *   case-insensitivity on the key) scopes a term to one field group:
 *   `title:` matches the title fields (userPreferred/native/english/romaji)
 *   but NOT synonyms, `tag:` matches tags[].name, and `staff:` matches staff
 *   names (userPreferred/full/native). Bare and phrase terms keep matching
 *   the whole set (title + synonyms + tags + staff). Only the `-` prefix
 *   negates a qualified term (`-tag:foo`); `tag:-foo` is not negation.
 * - `key:value` with a non-reserved key stays a bare word.
 *
 * Matching is case-insensitive plain substring within a term's field scope:
 * bare/phrase terms over title (userPreferred/native/english/romaji),
 * synonyms, tags[].name and staff[].name.{userPreferred,full,native};
 * qualified terms over their key's fields only. All positive terms must
 * match (AND); negative terms must not. Quoted phrases require the literal
 * phrase within a single field value. Description is deliberately not
 * matched even when present.
 */

export type ReservedKey = "staff" | "tag" | "title"

export interface ParsedTerm {
	negated: boolean
	kind: "bare" | "phrase" | "qualified"
	/** Literal value: the bare word, phrase, or qualified value. */
	value: string
	/** Reserved qualifier key. Present only for kind === "qualified". */
	key?: ReservedKey
}

/**
 * One scanned term with its source positions — the shared term scan behind
 * both parseQuery and the caret-context detector (ANIMEDES-222): one grammar,
 * one scan.
 */
export interface ScannedTerm {
	start: number
	end: number
	negated: boolean
	kind: "bare" | "phrase" | "qualified"
	/** Literal value: the bare word, phrase, or qualified value. */
	value: string
	/** Reserved qualifier key. Present only for kind === "qualified". */
	key?: ReservedKey
	/** Opening `"` index for quoted values; first value char index otherwise. */
	valueStart: number
	/** Opening `"` index; -1 when the value is not quoted. */
	openQuote: number
	/** Closing `"` index; -1 when the quote is unclosed. */
	closeQuote: number
}

interface StaffName {
	full?: null | string
	native?: null | string
	userPreferred?: null | string
}

interface StaffEntry {
	name?: null | StaffName
}

interface StaffConnection {
	edges?: null | readonly (null | undefined | { node?: null | StaffEntry })[]
	nodes?: null | readonly (null | StaffEntry | undefined)[]
}

export interface MatchableMedia {
	/** Deliberately excluded from the match set — see module doc. */
	description?: null | string
	title?: null | {
		english?: null | string
		native?: null | string
		romaji?: null | string
		userPreferred?: null | string
	}
	synonyms?: null | readonly (null | string | undefined)[]
	tags?: null | readonly (null | undefined | { name?: null | string })[]
	/** Accepts a plain array of staff entries or a GraphQL connection. */
	staff?: null | readonly (null | StaffEntry | undefined)[] | StaffConnection
}

const RESERVED_KEY_PATTERN = /^(title|tag|staff):/
const WHITESPACE_PATTERN = /\s/

function isWhitespace(ch: string | undefined): boolean {
	return ch !== undefined && WHITESPACE_PATTERN.test(ch)
}

function toReservedKey(value: string): null | ReservedKey {
	if (value === "title" || value === "tag" || value === "staff") {
		return value
	}
	return null
}

function parseQuotedValue(
	input: string,
	i: number,
	len: number
): [string, number, number] {
	let j = i
	while (j < len && input[j] !== '"') j++
	const value = input.slice(i, j)
	const closeQuote = j < len ? j : -1
	const next = j < len ? j + 1 : j
	return [value, next, closeQuote]
}

/**
 * Scans the query into terms, recording each term's source span and quote
 * positions. Shared by parseQuery (which drops the positions) and the
 * caret-context detector (which needs them) — one grammar, one scan.
 */
export function scanTerms(input: string): ScannedTerm[] {
	const terms: ScannedTerm[] = []
	const len = input.length
	let i = 0

	while (i < len) {
		while (i < len && isWhitespace(input[i])) i++
		if (i >= len) break

		const start = i
		let negated = false
		if (input[i] === "-" && i + 1 < len && !isWhitespace(input[i + 1])) {
			negated = true
			i++
		}

		if (input[i] === '"') {
			const openQuote = i
			const [value, next, closeQuote] = parseQuotedValue(input, i + 1, len)
			i = next
			void terms.push({
				closeQuote,
				end: next,
				kind: "phrase",
				negated,
				openQuote,
				start,
				value,
				valueStart: openQuote,
			})
			continue
		}

		const rest = input.slice(i)
		const keyMatch = RESERVED_KEY_PATTERN.exec(rest)
		if (keyMatch) {
			const key = toReservedKey(keyMatch[1] ?? "")
			if (key != null) {
				i += keyMatch[0].length
				if (input[i] === '"') {
					const openQuote = i
					const [value, next, closeQuote] = parseQuotedValue(input, i + 1, len)
					i = next
					void terms.push({
						closeQuote,
						end: next,
						key,
						kind: "qualified",
						negated,
						openQuote,
						start,
						value,
						valueStart: openQuote,
					})
				} else {
					const valueStart = i
					let j = i
					while (j < len && !isWhitespace(input[j])) j++
					const value = input.slice(valueStart, j)
					i = j
					void terms.push({
						closeQuote: -1,
						end: j,
						key,
						kind: "qualified",
						negated,
						openQuote: -1,
						start,
						value,
						valueStart,
					})
				}
				continue
			}
		}

		const valueStart = i
		let j = i
		while (j < len && !isWhitespace(input[j])) j++
		const value = input.slice(valueStart, j)
		i = j
		void terms.push({
			closeQuote: -1,
			end: j,
			kind: "bare",
			negated,
			openQuote: -1,
			start,
			value,
			valueStart,
		})
	}

	return terms
}

export function parseQuery(input: string): ParsedTerm[] {
	return scanTerms(input).map((term) =>
		term.key != null
			? {
					key: term.key,
					kind: term.kind,
					negated: term.negated,
					value: term.value,
				}
			: { kind: term.kind, negated: term.negated, value: term.value }
	)
}

function isStaffConnection(
	staff: NonNullable<MatchableMedia["staff"]>
): staff is StaffConnection {
	return !Array.isArray(staff)
}

export function staffEntries(
	staff: NonNullable<MatchableMedia["staff"]>
): StaffEntry[] {
	const entries: StaffEntry[] = []
	if (isStaffConnection(staff)) {
		for (const edge of staff.edges ?? []) {
			if (edge?.node != null) void entries.push(edge.node)
		}
		for (const member of staff.nodes ?? []) {
			if (member != null) void entries.push(member)
		}
		return entries
	}
	for (const member of staff) {
		if (member != null) void entries.push(member)
	}
	return entries
}

/** The title fields (userPreferred/native/english/romaji); excludes synonyms. */
function titleFields(item: MatchableMedia): string[] {
	const fields: string[] = []
	const title = item.title
	if (title != null) {
		for (const value of [
			title.userPreferred,
			title.native,
			title.english,
			title.romaji,
		]) {
			if (typeof value === "string" && value.length !== 0)
				void fields.push(value)
		}
	}
	return fields
}

/** The `tags[].name` values. */
function tagFields(item: MatchableMedia): string[] {
	const fields: string[] = []
	for (const tag of item.tags ?? []) {
		if (typeof tag?.name === "string" && tag.name.length !== 0)
			void fields.push(tag.name)
	}
	return fields
}

/** The staff name values (userPreferred/full/native). */
function staffFields(item: MatchableMedia): string[] {
	const fields: string[] = []
	for (const member of item.staff != null ? staffEntries(item.staff) : []) {
		const name = member.name
		if (name == null) continue
		for (const value of [name.userPreferred, name.full, name.native]) {
			if (typeof value === "string" && value.length !== 0)
				void fields.push(value)
		}
	}
	return fields
}

/** Every field a bare/phrase term matches: title + synonyms + tags + staff. */
function collectFields(item: MatchableMedia): string[] {
	const fields = titleFields(item)
	for (const value of item.synonyms ?? []) {
		if (typeof value === "string" && value.length !== 0) void fields.push(value)
	}
	for (const value of tagFields(item)) void fields.push(value)
	for (const value of staffFields(item)) void fields.push(value)
	return fields
}

/** Lowercased field pools per match scope, computed once for the whole group. */
function fieldPools(items: readonly MatchableMedia[]): {
	full: string[]
	staff: string[]
	tag: string[]
	title: string[]
} {
	const full: string[] = []
	const staff: string[] = []
	const tag: string[] = []
	const title: string[] = []

	for (const item of items) {
		for (const value of titleFields(item)) {
			void title.push(value)
			void full.push(value)
		}
		for (const value of item.synonyms ?? []) {
			if (typeof value === "string" && value.length !== 0) void full.push(value)
		}
		for (const value of tagFields(item)) {
			void tag.push(value)
			void full.push(value)
		}
		for (const value of staffFields(item)) {
			void staff.push(value)
			void full.push(value)
		}
	}

	const lower = (fields: readonly string[]) =>
		fields.map((field) => field.toLowerCase())
	return {
		full: lower(full),
		staff: lower(staff),
		tag: lower(tag),
		title: lower(title),
	}
}

/**
 * Returns true when `items` satisfies every term in `terms`, evaluated as one
 * unit: a positive term needs any single member to match, while a negated term
 * must miss every member. A list entry that shows several titles therefore
 * keeps `-foo` out when any of its titles contains `foo`.
 *
 * Qualified terms (`title:`/`tag:`/`staff:`) match only within their key's
 * fields; bare and phrase terms match the whole field set. An empty term list
 * matches everything.
 */
export function matchesGroup(
	items: readonly MatchableMedia[],
	terms: ParsedTerm[]
): boolean {
	const pools = fieldPools(items)

	return terms.every((term) => {
		const value = term.value.toLowerCase()
		const pool =
			term.kind === "qualified" && term.key != null
				? pools[term.key]
				: pools.full
		const found = pool.some((field) => field.includes(value))
		return term.negated ? !found : found
	})
}

/** Returns true when the single `item` satisfies every term in `terms`. */
export function matches(item: MatchableMedia, terms: ParsedTerm[]): boolean {
	return matchesGroup([item], terms)
}
