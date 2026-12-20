import { Button, ButtonIcon } from "@animedes/components/Button"
import { CompositeItem } from "@ariakit/react"
import ReactRelay, { useMutation } from "react-relay"
import MaterialSymbolsSyncArrowDown from "~icons/material-symbols/sync-arrow-down"

import { useFragment } from "../Network"

import type { SyncMedia_entry_plural$key } from "~/gql/SyncMedia_entry_plural.graphql"
import type { SyncMedia_mediaListCollection$key } from "~/gql/SyncMedia_mediaListCollection.graphql"
import type { SyncMedia_source$key } from "~/gql/SyncMedia_source.graphql"
import type { SyncMedia_updatable$key } from "~/gql/SyncMedia_updatable.graphql"
import type { SyncMediaMutation } from "~/gql/SyncMediaMutation.graphql"

const { graphql } = ReactRelay

export function SyncMedia(props: {
	mediaListCollection: SyncMedia_mediaListCollection$key
	source: SyncMedia_source$key
	targetEntries: SyncMedia_entry_plural$key
	targetMediaIds: number[]
}) {
	const targets = new Map(
		useFragment(
			graphql`
				fragment SyncMedia_entry_plural on MediaList
				@throwOnFieldError
				@relay(plural: true) {
					id
					startedAt {
						day
						month
						year
					}
					completedAt {
						day
						month
						year
					}
					media {
						id
					}
				}
			`,
			props.targetEntries
		).map((target) => [Number(target.media?.id), target])
	)

	const source = useFragment(
		graphql`
			fragment SyncMedia_source on MediaList @throwOnFieldError {
				id
				private
				status
				startedAt {
					day
					month
					year
				}
				completedAt {
					day
					month
					year
				}
			}
		`,
		props.source
	)

	const [mutation, inFlight] = useMutation<SyncMediaMutation>(graphql`
		mutation SyncMediaMutation(
			$status: MediaListStatus
			$startedAt: FuzzyDateInput
			$completedAt: FuzzyDateInput
			$private: Boolean
			$mediaId: Int!
		) @raw_response_type {
			SaveMediaListEntry(
				mediaId: $mediaId
				status: $status
				startedAt: $startedAt
				completedAt: $completedAt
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
					...SyncMedia_matchFields
					...MediaListItem_media
					...AddToList_media
				}
				...MediaListItem_entry
				...AddToList_originalEntry
				...SyncMedia_entry_plural
				...SyncMedia_source
				...ProgressIncrement_entry
				...SyncMedia_assignable
			}
		}

					fragment SyncMedia_matchFields on Media @inline @throwOnFieldError {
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

	const mediaListCollection = useFragment(
		graphql`
			fragment SyncMedia_mediaListCollection on MediaListCollection
			@throwOnFieldError {
				lists {
					status
					entries {
						id
						...SyncMedia_assignable
					}
					...SyncMedia_updatable @alias
				}
			}
		`,
		props.mediaListCollection
	)

	return (
		<form
			className="flex justify-end"
			action={() => {
				for (const mediaId of props.targetMediaIds) {
					const currentEntry = targets.get(mediaId)

					void mutation({
						variables: {
							mediaId: mediaId,
							status: source.status,
							private: source.private,

							completedAt:
								currentEntry?.completedAt?.day == null
								&& currentEntry?.completedAt?.month == null
								&& currentEntry?.completedAt?.year == null
									? source.completedAt
									: null,
							startedAt:
								currentEntry?.startedAt?.day == null
								&& currentEntry?.startedAt?.month == null
								&& currentEntry?.startedAt?.year == null
									? source.startedAt
									: null,
						},
						updater: (store, response) => {
							for (const list of mediaListCollection.lists ?? []) {
								if (list != null && list.status === source.status) {
									const { updatableData } =
										store.readUpdatableFragment<SyncMedia_updatable$key>(
											graphql`
												fragment SyncMedia_updatable on MediaListGroup
												@updatable {
													entries {
														id
														...SyncMedia_assignable
													}
												}
											`,
											list.SyncMedia_updatable
										)

									if (response?.SaveMediaListEntry != null) {
										updatableData.entries = [
											...(list.entries?.filter((entry) => entry != null) ?? []),
											response.SaveMediaListEntry,
										]
									}
								}
							}
						},
					})
				}
			}}
		>
			<Button type="submit" render={<CompositeItem />} disabled={inFlight}>
				Sync
				<ButtonIcon>
					<MaterialSymbolsSyncArrowDown></MaterialSymbolsSyncArrowDown>
				</ButtonIcon>
			</Button>
		</form>
	)
}

void graphql`
	fragment SyncMedia_assignable on MediaList @assignable {
		__typename
	}
`
