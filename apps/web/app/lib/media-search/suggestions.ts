/**
 * Caret-context detection for the user-list search suggestion combobox.
 *
 * The detector reads the input's value and caret (selectionStart) only — no
 * DOM coupling beyond that pair — and decides which suggestions the popup
 * offers. The contract was settled in ANIMEDES-210 and refined by the
 * ANIMEDES-214/215/216 resolutions:
 *
 * - Value context — caret inside a tag:/staff: value: case-insensitive
 *   prefix suggestions (alphabetical, cap 10 — ANIMEDES-215); a complete
 *   valid term offers its negation, a negated term the undo (negating always
 *   inserts the quoted form — ANIMEDES-214 Q3/Q4).
 * - title: never offers values (no enumerable set); a complete quoted
 *   title: term still offers negation/undo.
 * - Caret inside/before the key text (mid-`tag:`) → empty prefix → all
 *   loaded values for tag:/staff:; none for title: (ANIMEDES-214 Q5).
 * - Insertion context — any other position, including a bare `-`: the keys
 *   list.
 * - Bare unclosed quote `"foo` → offer qualifying as `title:"foo"`.
 *
 * Term scanning is shared with parseQuery (./query) — one grammar, one scan.
 * Suggestion values come from the loaded list entries (ANIMEDES-212):
 * tags[].name and staff names; validity (ANIMEDES-213) is membership in that
 * source, case-insensitively.
 */

import { scanTerms, staffEntries } from "./query"

import type { MatchableMedia, ReservedKey, ScannedTerm } from "./query"

export interface Suggestion {
	/** Text the term's value is replaced with on selection (in-place completion). */
	insert: string
	/** Label shown in the popup. */
	label: string
}

export type SuggestionContext =
	/** Caret inside a tag:/staff: value: prefix matches (negation preserved while negated). */
	| {
			key: ReservedKey
			kind: "values"
			negated: boolean
			suggestions: Suggestion[]
	  }
	/** Any other position (incl. a bare `-`): offer the keys. */
	| { kind: "keys" }
	/** Caret at a complete, valid term: offer its negation. */
	| { kind: "negate"; term: string }
	/** Nothing to offer (e.g. partial `title:` value — no enumerable values). */
	| { kind: "none" }
	/** Bare unclosed quote `"foo`: offer qualifying it as `title:"foo"`. */
	| { kind: "qualify-phrase"; suggestion: Suggestion }
	/** Caret at a complete, valid NEGATED term: offer the undo. */
	| { kind: "unnegate"; term: string }

/** Prefix suggestions are capped (ANIMEDES-215); alphabetical wins past the cap. */
const SUGGESTION_CAP = 10

/**
 * Every loaded value for `key` — tags[].name for tag:, staff names
 * (userPreferred/full/native) for staff: — deduplicated. title: has no
 * enumerable set (ANIMEDES-210).
 */
function loadedValues(
	key: ReservedKey,
	entries: readonly MatchableMedia[]
): string[] {
	if (key === "title") return []
	const out: string[] = []
	for (const entry of entries) {
		if (key === "tag") {
			for (const tag of entry.tags ?? []) {
				if (typeof tag?.name === "string" && tag.name.length !== 0)
					void out.push(tag.name)
			}
		} else {
			for (const member of staffEntries(entry.staff ?? [])) {
				const name = member.name
				if (name == null) continue
				for (const value of [name.userPreferred, name.full, name.native]) {
					if (typeof value === "string" && value.length !== 0)
						void out.push(value)
				}
			}
		}
	}
	return [...new Set(out)]
}

/** Case-insensitive prefix matches, alphabetical, capped (ANIMEDES-215). */
function prefixSuggestions(values: string[], typed: string): Suggestion[] {
	const prefix = typed.toLowerCase()
	return values
		.filter((value) => value.toLowerCase().startsWith(prefix))
		.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
		.slice(0, SUGGESTION_CAP)
		.map((label) => ({ insert: `"${label}"`, label }))
}

/** The typed content of a term, given the caret's position within it. */
function typedContent(term: ScannedTerm, pos: number, value: string): string {
	if (pos < term.valueStart) {
		// Caret inside/before the key text: empty prefix (ANIMEDES-214 Q5).
		return ""
	}
	if (term.openQuote !== -1 && term.closeQuote !== -1) {
		// Closed quote: the term is complete; the value is between the quotes.
		return value.slice(term.openQuote + 1, term.closeQuote)
	}
	if (term.openQuote !== -1) {
		// Unclosed quote: lenient — the value runs to the caret (like the parser).
		return value.slice(term.openQuote + 1, pos)
	}
	// Bare value: everything typed so far, up to the caret.
	return value.slice(term.valueStart, pos)
}

/** The term's text with its leading `-` removed (the unnegation offer). */
function unnegatedTerm(term: ScannedTerm, value: string): string {
	return value.slice(term.start + (term.negated ? 1 : 0), term.end)
}

function qualifiedContext(
	term: ScannedTerm,
	pos: number,
	value: string,
	entries: readonly MatchableMedia[]
): SuggestionContext {
	const { negated } = term
	const key = term.key
	if (key == null) return { kind: "none" }
	const typed = typedContent(term, pos, value)

	if (key === "title") {
		// title: never offers values. A complete quoted term still gets the
		// negation/undo offer; a partial value or a caret inside the key text
		// offers nothing (Q5 applies to tag:/staff: only).
		if (pos < term.valueStart) return { kind: "none" }
		if (term.openQuote === -1 || term.closeQuote === -1) return { kind: "none" }
		const termText = unnegatedTerm(term, value)
		return negated
			? { kind: "unnegate", term: termText }
			: { kind: "negate", term: `-${termText}` }
	}

	const values = loadedValues(key, entries)
	const isValid = values.some(
		(candidate) => candidate.toLowerCase() === typed.toLowerCase()
	)
	if (isValid) {
		// Complete, valid term → negation / undo offer. Negating always
		// inserts the quoted form (ANIMEDES-214 Q3/Q4).
		return negated
			? { kind: "unnegate", term: unnegatedTerm(term, value) }
			: { kind: "negate", term: `-${key}:"${typed}"` }
	}

	return {
		kind: "values",
		key,
		negated,
		suggestions: prefixSuggestions(values, typed),
	}
}

/**
 * The suggestion context for the caret's position in `value`: which popup
 * the combobox should show, per the contract in the module doc.
 */
export function getSuggestionContext(
	value: string,
	caret: number,
	entries: readonly MatchableMedia[]
): SuggestionContext {
	const pos = Math.min(Math.max(caret, 0), value.length)
	const term = scanTermAt(value, pos)
	if (term == null) return { kind: "keys" }

	if (term.kind === "bare") return { kind: "keys" }

	if (term.kind === "phrase") {
		// A bare unclosed quote is offered as a qualified title phrase; a
		// closed bare phrase is an ordinary term (insertion context).
		return term.closeQuote === -1
			? {
					kind: "qualify-phrase",
					suggestion: {
						insert: `title:"${term.value}"`,
						label: `title:"${term.value}"`,
					},
				}
			: { kind: "keys" }
	}

	return qualifiedContext(term, pos, value, entries)
}

/** The scanned term whose span contains `pos`, if any. */
function scanTermAt(value: string, pos: number): null | ScannedTerm {
	return (
		scanTerms(value).find((term) => term.start <= pos && pos <= term.end)
		?? null
	)
}
