import { classes } from "@animedes/components/classes"
import { stable } from "@animedes/react-stable"
import * as Ariakit from "@ariakit/react"
import { useEffect, useRef, useState } from "react"
import { Form, useLocation, useNavigation, useSubmit } from "react-router"
import { m } from "~/lib/paraglide"
import MaterialSymbolsSearch from "~icons/material-symbols/search"

import { scanTerms } from "./query"
import { getSuggestionContext } from "./suggestions"

import type { MatchableMedia } from "./query"
import type { SuggestionContext } from "./suggestions"
import type { ComponentProps, ReactNode } from "react"

export interface ListSearchFormProps extends ComponentProps<"input"> {
	/** Loaded list entries the popup suggests values from (ANIMEDES-212). */
	entries?: readonly MatchableMedia[]
}

/**
 * The keys a bare term can be qualified with — the insertion context's
 * offers (ANIMEDES-210: any other position offers the keys list).
 */
const KEY_ITEMS: readonly PopupItem[] = [
	{ id: "key:title", label: "title:", insert: "title:" },
	{ id: "key:tag", label: "tag:", insert: "tag:" },
	{ id: "key:staff", label: "staff:", insert: "staff:" },
]

interface PopupItem {
	id: string
	label: string
	/** Replacement text applied on selection. */
	insert: string
}

/**
 * The popup's items for a suggestion context, or `null` to hide it entirely:
 * ANIMEDES-216 hides the popup when a tag:/staff: prefix has no matches
 * (no "no matching values" row), and a `none` context offers nothing.
 */
function popupItems(
	context: SuggestionContext,
	entries: readonly MatchableMedia[]
): null | readonly PopupItem[] {
	switch (context.kind) {
		case "keys":
			return KEY_ITEMS
		case "negate":
		case "unnegate":
			return [
				{
					id: `term:${context.term}`,
					label: context.term,
					insert: context.term,
				},
			]
		case "none":
			return null
		case "qualify-phrase":
			return [
				{
					id: `qualify:${context.suggestion.insert}`,
					label: context.suggestion.label,
					insert: context.suggestion.insert,
				},
			]
		case "values":
			return context.suggestions.length === 0
				? null
				: context.suggestions.map((suggestion) => ({
						id: `value:${suggestion.insert}`,
						label: suggestion.label,
						insert: suggestion.insert,
					}))
	}
}

/**
 * Applies a selection to the input's value. The replacement spans are
 * computed from the term scan (caret only locates the term), so selection is
 * robust to caret drift:
 *
 * - values — in-place completion: the term's value content is replaced with
 *   the quoted insert (`tag:CO` + COMEDY → `tag:"COMEDY"`; ANIMEDES-214
 *   Q3/Q4). An existing quoted value is replaced including its quotes.
 * - negate/unnegate/qualify-phrase — the whole term's span is replaced with
 *   the offer's text.
 * - keys — the key is inserted at the bare/phrase term's start so typed text
 *   survives as the value (`da` + tag: → `tag:da`, caret after the surviving
 *   text); with no term, at the caret.
 *
 * The value is written through the native setter and announced with an
 * `input` event, so the selection runs the same path as typing: the context
 * recomputes (ANIMEDES-216: the popup stays open after a selection) and the
 * form submits, keeping the URL in step with the input.
 */
function applySuggestion(
	input: HTMLInputElement,
	context: SuggestionContext,
	caret: number,
	item: PopupItem
) {
	const value = input.value
	const term = scanTerms(value).find(
		(scanned) => scanned.start <= caret && caret <= scanned.end
	)

	let start: number
	let end: number
	// Text of the term that survives the replacement (keys inserts a key before
	// it); the caret lands after the inserted text plus the survivor.
	let keep = 0
	switch (context.kind) {
		case "keys": {
			const bare = term != null && term.kind !== "qualified"
			start = bare ? term.start : caret
			end = start
			keep = bare ? term.end - term.start : 0
			break
		}
		case "negate":
		case "qualify-phrase":
		case "unnegate": {
			if (term == null) return
			start = term.start
			end = term.end
			break
		}
		case "none":
			return
		case "values": {
			if (term?.kind !== "qualified") return
			const quoted = term.openQuote !== -1 && term.closeQuote !== -1
			start = quoted ? term.openQuote : term.valueStart
			end = quoted ? term.closeQuote + 1 : term.end
			break
		}
	}

	const next = value.slice(0, start) + item.insert + value.slice(end)
	const nextCaret = start + item.insert.length + keep
	input.focus()
	// React's value tracker only sees changes made through the native setter.
	Object.getOwnPropertyDescriptor(
		HTMLInputElement.prototype,
		"value"
	)?.set?.call(input, next)
	input.setSelectionRange(nextCaret, nextCaret)
	void input.dispatchEvent(new Event("input", { bubbles: true }))
}

/**
 * Swallows the `AbortError` a `replace` navigation rejects with when a
 * newer change supersedes it before it settles — typing and suggestion
 * selections submit on every change, so overlapping submits are expected.
 * Any other rejection is a real failure and is rethrown.
 */
export function swallowAbort(promise: Promise<void>): Promise<void> {
	return promise.catch((error: unknown) => {
		if (error instanceof DOMException && error.name === "AbortError") return
		throw error
	})
}

export function ListSearchForm({
	className,
	entries = [],
	...props
}: ListSearchFormProps): ReactNode {
	const location = useLocation()
	const navigation = useNavigation()
	const submit = useSubmit()
	// The store is branded stable so the anchor effect below can list it in its
	// deps (the repo's react-stable typing requires StableMark deps).
	const combobox = stable(Ariakit.useComboboxStore())
	const inputRef = useRef<HTMLInputElement>(null)
	// The caret context at the last input/select event: the popup's items and
	// the selection's replacement spans both derive from it.
	const [popup, setPopup] = useState<null | {
		caret: number
		context: SuggestionContext
	}>(null)

	// The popover anchors to the input (ANIMEDES-219: input width via
	// `sameWidth`, auto-flip when the viewport is short). Ariakit does not
	// auto-anchor the combobox popover, so the anchor is registered here —
	// the same wiring `ComboboxAnchor` performs.
	useEffect(() => {
		const input = inputRef.current
		if (input != null) combobox.setAnchorElement(input)
		return () => {
			combobox.setAnchorElement(null)
		}
	}, [combobox])

	// The hidden fields come from the pending navigation when one exists, so
	// submitting the search does not cancel an in-flight sort/filter change
	// or drop its params from the URL.
	const source =
		navigation.location?.pathname === location.pathname
			? navigation.location
			: location
	const searchParams = new URLSearchParams(source.search)

	const query = searchParams.get("q") ?? ""

	const recompute = (input: HTMLInputElement) => {
		const caret = input.selectionStart ?? input.value.length
		setPopup({
			caret,
			context: getSuggestionContext(input.value, caret, entries),
		})
	}

	const items = popup == null ? null : popupItems(popup.context, entries)

	return (
		<Form
			method="get"
			// Without an action the form resolves to the :typelist route's path,
			// dropping a selected tab owned by the :selected? child route. A
			// pending navigation's pathname owns the tab the user is heading
			// to, so submitting there keeps the tab switch instead of
			// superseding it back to the committed tab.
			action={navigation.location?.pathname ?? location.pathname}
			onChange={(event) => {
				void swallowAbort(
					submit(event.currentTarget, { replace: true })
				)
			}}
			className={classes("relative flex items-center", className)}
		>
			{[...searchParams.entries()]
				.filter(([key]) => key !== "q")
				.map(([key, value], index) => (
					<input
						key={`${index}:${key}`}
						data-key={`${index}:${key}`}
						type="hidden"
						name={key}
						value={value}
					/>
				))}
			<MaterialSymbolsSearch className="text-on-surface-variant pointer-events-none absolute ms-3 size-5" />
			<Ariakit.ComboboxProvider store={combobox}>
				<Ariakit.Combobox
					ref={inputRef}
					{...props}
					type="search"
					name="q"
					defaultValue={query}
					aria-label={m.list_search()}
					placeholder={m.list_search()}
					className="text-body-md text-on-surface placeholder:text-on-surface-variant bg-surface-container-high h-10 min-w-0 flex-1 rounded-full ps-10 pe-3 outline-hidden"
					onChange={(event) => {
						recompute(event.currentTarget)
						props.onChange?.(event)
					}}
					onSelect={(event) => {
						// Caret moved without a value change (arrow keys, click):
						// keep the context and the selection's spans in step.
						recompute(event.currentTarget)
					}}
				/>
				{items != null && items.length !== 0 && (
					<Ariakit.ComboboxPopover
						sameWidth
						gutter={4}
						className="border-outline-variant bg-surface-container-high text-body-md text-on-surface z-10 rounded-xl border py-1"
					>
						{items.map((item) => (
							<Ariakit.ComboboxItem
								key={item.id}
								data-key={item.id}
								value={item.insert}
								onClick={(event) => {
									// Selection replaces the default hide-and-set:
									// apply the offer in place and keep the popup
									// open (ANIMEDES-216).
									event.preventDefault()
									const input = inputRef.current
									if (input != null && popup != null) {
										applySuggestion(input, popup.context, popup.caret, item)
									}
								}}
								className="text-on-surface data-[active-item]:bg-surface-container-highest cursor-pointer px-3 py-1.5"
							>
								{item.label}
							</Ariakit.ComboboxItem>
						))}
					</Ariakit.ComboboxPopover>
				)}
			</Ariakit.ComboboxProvider>
		</Form>
	)
}
