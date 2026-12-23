import { Button, Icon } from "@animedes/components/Button"
import ReactRelay, { useMutation } from "react-relay"
import { m } from "~/lib/paraglide"
import MaterialSymbolsVisibilityOff from "~icons/material-symbols/visibility-off"

import type { ReactNode } from "react"
import type { AddToPlannedMutation } from "~/gql/AddToPlannedMutation.graphql"

const { graphql } = ReactRelay

/**
 * The response carries the new entry through `SaveMediaListEntry.media`, so
 * Relay writes it onto the media the credit list already reads and the row
 * turns into a `Planned` one without any local state.
 */
const SavePlanned = graphql`
	mutation AddToPlannedMutation($mediaId: Int!, $private: Boolean)
	@raw_response_type {
		SaveMediaListEntry(mediaId: $mediaId, status: PLANNING, private: $private) {
			id
			private
			status
			media {
				id
				mediaListEntry {
					status
					private
					...MediaListItem_entry
				}
			}
		}
	}
`

export function AddToPlanned({ mediaId }: { mediaId: number }): ReactNode {
	const [mutate, inFlight] = useMutation<AddToPlannedMutation>(SavePlanned)

	const add = (isPrivate: boolean) => {
		void mutate({ variables: { mediaId, private: isPrivate } })
	}

	return (
		<div className="flex items-center gap-1">
			<form
				action={() => {
					add(false)
				}}
			>
				<Button type="submit" variant="text" disabled={inFlight}>
					{m.staff_add_to_planned()}
				</Button>
			</form>
			<form
				action={() => {
					add(true)
				}}
			>
				<Icon
					type="submit"
					disabled={inFlight}
					label={{ kind: "ariakit-tooltip", value: m.staff_add_private() }}
				>
					<MaterialSymbolsVisibilityOff />
				</Icon>
			</form>
		</div>
	)
}
