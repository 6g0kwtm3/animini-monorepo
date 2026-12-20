import { Button, ButtonIcon } from "@animedes/components/Button"
import { CompositeItem } from "@ariakit/react"
import ReactRelay, { useMutation } from "react-relay"
import MaterialSymbolsVisibilityOff from "~icons/material-symbols/visibility-off"

import { useFragment } from "../Network"

import type { FragmentRefs } from "relay-runtime"
import type { AddToList_media$key } from "~/gql/AddToList_media.graphql"
import type { AddToList_mediaListCollection$key } from "~/gql/AddToList_mediaListCollection.graphql"
import type { AddToList_originalEntry$key } from "~/gql/AddToList_originalEntry.graphql"
import type { AddToListMutation } from "~/gql/AddToListMutation.graphql"

const { graphql } = ReactRelay

export function AddToList({
	media: mediaKey,
	originalEntry,
	mediaListCollection: mediaListCollectionKey,
}: {
	media: AddToList_media$key
	mediaListCollection: AddToList_mediaListCollection$key
	originalEntry: AddToList_originalEntry$key
}) {
	const source = useFragment(
		graphql`
			fragment AddToList_originalEntry on MediaList @throwOnFieldError {
				id
				private
				status
			}
		`,
		originalEntry
	)

	const media = useFragment(
		graphql`
			fragment AddToList_media on Media @throwOnFieldError {
				id
			}
		`,
		mediaKey
	)

	const [mutate, inFlight] = useMutation<AddToListMutation>(graphql`
		mutation AddToListMutation(
			$mediaId: Int!
			$status: MediaListStatus!
			$private: Boolean
		) @raw_response_type {
			SaveMediaListEntry(
				mediaId: $mediaId
				status: $status
				private: $private
			) {
				id
				status
				media {
					id
					relations {
						edges {
							id
							relationType(version: 3)
							node {
								id
								...MediaListItem_media
								...AddToList_media
							}
						}
					}
					...AddToList_matchFields
					...MediaListItem_media
					...AddToList_media
				}
				...MediaListItem_entry
				...AddToList_originalEntry
				...SyncMedia_entry_plural
				...SyncMedia_source
				...ProgressIncrement_entry
				...AddToList_assignable
			}
		}

					fragment AddToList_matchFields on Media @inline @throwOnFieldError {
						title {
							userPreferred
							native
							english
							romaji
						}
						synonyms
						tags {
							name
						}
						# perPage: 10 caps matcher coverage to the first 10 staff credits (issue scope);
						# searches matching later credits are intentionally not covered
						staff(perPage: 10) @catch(to: NULL) {
							edges {
								node {
									name {
										userPreferred
										full
										native
									}
								}
							}
						}
					}
	`)

	return (
		<form
			className="flex justify-end"
			action={() => {
				void mutate({
					variables: {
						mediaId: Number(media.id),
						status: source.status ?? "PLANNING",
						private: source.private,
					},
					// optimisticResponse: {
					// 	SaveMediaListEntry: {
					// 		__typename: "MediaList",
					// 		id: Math.random(),
					// 		status: source.status ?? "PLANNING",
					// 		private: source.private,
					// 	},
					// },
					updater: (store, response) => {
						const { updatableData: mediaListCollection } =
							store.readUpdatableFragment<AddToList_mediaListCollection$key>(
								graphql`
									fragment AddToList_mediaListCollection on MediaListCollection
									@updatable {
										lists {
											status
											entries {
												__typename
												__id
												...AddToList_assignable
											}
										}
									}
								`,
								mediaListCollectionKey
							)

						for (const list of mediaListCollection.lists ?? []) {
							if (list != null && list.status === source.status) {
								if (response?.SaveMediaListEntry != null) {
									list.entries = [
										...(list.entries?.filter(
											(
												entry
											): entry is {
												readonly " $fragmentSpreads": FragmentRefs<"AddToList_assignable">
												readonly __id: string
												readonly __typename: "MediaList"
											} => entry != null
										) ?? []),
										response.SaveMediaListEntry,
									]
								}
							}
						}
					},
				})
			}}
		>
			<Button type="submit" render={<CompositeItem />} disabled={inFlight}>
				Add to list
				{source.private ? (
					<ButtonIcon>
						<MaterialSymbolsVisibilityOff></MaterialSymbolsVisibilityOff>
					</ButtonIcon>
				) : null}
			</Button>
		</form>
	)
}
void graphql`
	fragment AddToList_assignable on MediaList @assignable {
		__typename
	}
`
