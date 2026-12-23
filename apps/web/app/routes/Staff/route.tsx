import { A } from "@animedes/a"
import { AppBar, AppBarTitle } from "@animedes/components/AppBar"
import { Badge } from "@animedes/components/Badge"
import { Breadcrumb, BreadcrumbItem } from "@animedes/components/Breadcrumb"
import { button } from "@animedes/components/button.styles"
import { Card } from "@animedes/components/Card"
import { Checkbox } from "@animedes/components/Checkbox"
import { Label } from "@animedes/components/Label"
import { LayoutBody, LayoutPane } from "@animedes/components/Layout"
import { List } from "@animedes/components/List"
import { Skeleton } from "@animedes/components/Skeleton"
import * as Ariakit from "@ariakit/react"
import { useState, type ComponentRef, type ReactNode } from "react"
import ReactRelay from "react-relay"
import { isRouteErrorResponse, useLocation, useRouteError } from "react-router"
import { MediaListItem } from "~/lib/entry/MediaListItem"
import { loadQuery, usePreloadedQuery } from "~/lib/Network"
import { m } from "~/lib/paraglide"
import { route_login } from "~/lib/route"
import { useWindowVirtualizer } from "~/lib/use-window-virtualizer"

import { AddToPlanned } from "./AddToPlanned"
import { Params } from "./schema"

import type { Route } from "./+types/route"
import type { MediaListItem_entry$key } from "~/gql/MediaListItem_entry.graphql"
import type { MediaListItem_media$key } from "~/gql/MediaListItem_media.graphql"
import type {
	routeStaffQuery,
	routeStaffQuery$data,
} from "~/gql/routeStaffQuery.graphql"

const { graphql } = ReactRelay

/**
 * Both credit connections cap a page at 25, so the query names ten pages of each
 * kind and reads the lot in one request. Beyond that the list is truncated
 * rather than paged, and the toolbar says so.
 */
type CreditSource = "PRODUCTION" | "VOICE"

const StaffQuery = graphql`
	query routeStaffQuery($staffId: Int!) @raw_response_type @throwOnFieldError {
		Staff(id: $staffId) {
			id
			name {
				full
				native
			}
			image {
				large
			}
			languageV2
			primaryOccupations
			p1: staffMedia(page: 1, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			p2: staffMedia(page: 2, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			p3: staffMedia(page: 3, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			p4: staffMedia(page: 4, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			p5: staffMedia(page: 5, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			p6: staffMedia(page: 6, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			p7: staffMedia(page: 7, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			p8: staffMedia(page: 8, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			p9: staffMedia(page: 9, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			p10: staffMedia(page: 10, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			v1: characterMedia(page: 1, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			v2: characterMedia(page: 2, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			v3: characterMedia(page: 3, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			v4: characterMedia(page: 4, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			v5: characterMedia(page: 5, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			v6: characterMedia(page: 6, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			v7: characterMedia(page: 7, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			v8: characterMedia(page: 8, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			v9: characterMedia(page: 9, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
			v10: characterMedia(page: 10, perPage: 25, sort: [POPULARITY_DESC]) {
				pageInfo {
					hasNextPage
				}
				nodes {
					id
					type
					popularity
					mediaListEntry {
						status
						private
						...MediaListItem_entry @alias
					}
					...MediaListItem_media @alias
				}
			}
		}
	}
`

type StaffData = NonNullable<routeStaffQuery$data["Staff"]>

type CreditsConnection = NonNullable<StaffData["p1"]>

type StaffCreditNode = NonNullable<
	NonNullable<CreditsConnection["nodes"]>[number]
>

interface StaffCredit {
	media: StaffCreditNode
	sources: readonly CreditSource[]
}

interface StaffCredits {
	credits: readonly StaffCredit[]
	/** The last page of a connection still had more, so the list is incomplete. */
	truncated: boolean
}

/** Every page the query asked for, in the order the merge should read it. */
function creditPages(
	staff: StaffData
): readonly (readonly [CreditsConnection["nodes"], CreditSource])[] {
	return [
		[staff.p1?.nodes, "PRODUCTION"],
		[staff.p2?.nodes, "PRODUCTION"],
		[staff.p3?.nodes, "PRODUCTION"],
		[staff.p4?.nodes, "PRODUCTION"],
		[staff.p5?.nodes, "PRODUCTION"],
		[staff.p6?.nodes, "PRODUCTION"],
		[staff.p7?.nodes, "PRODUCTION"],
		[staff.p8?.nodes, "PRODUCTION"],
		[staff.p9?.nodes, "PRODUCTION"],
		[staff.p10?.nodes, "PRODUCTION"],
		[staff.v1?.nodes, "VOICE"],
		[staff.v2?.nodes, "VOICE"],
		[staff.v3?.nodes, "VOICE"],
		[staff.v4?.nodes, "VOICE"],
		[staff.v5?.nodes, "VOICE"],
		[staff.v6?.nodes, "VOICE"],
		[staff.v7?.nodes, "VOICE"],
		[staff.v8?.nodes, "VOICE"],
		[staff.v9?.nodes, "VOICE"],
		[staff.v10?.nodes, "VOICE"],
	]
}

function collectCredits(staff: StaffData): StaffCredits {
	const byMediaId = new Map<number, StaffCredit>()

	for (const [nodes, source] of creditPages(staff)) {
		for (const node of nodes ?? []) {
			if (node == null) {
				continue
			}

			const mediaId = Number(node.id)
			const existing = byMediaId.get(mediaId)

			void byMediaId.set(mediaId, {
				// Whichever page already knows the viewer's entry describes the
				// media no worse than this one, and Relay fills it in for both.
				media: existing?.media.mediaListEntry ? existing.media : node,
				sources: existing?.sources.includes(source)
					? existing.sources
					: [...(existing?.sources ?? []), source],
			})
		}
	}

	return {
		credits: byMediaId
			.values()
			.toArray()
			.toSorted(
				(a, b) => (b.media.popularity ?? 0) - (a.media.popularity ?? 0)
			),
		truncated:
			staff.p10?.pageInfo?.hasNextPage === true
			|| staff.v10?.pageInfo?.hasNextPage === true,
	}
}

function isOnList(credit: StaffCredit): boolean {
	return credit.media.mediaListEntry != null
}

function creditSourcesLabel(sources: readonly CreditSource[]): string {
	return sources
		.map((source) =>
			source === "VOICE" ? m.staff_credit_voice() : m.staff_credit_production()
		)
		.join(" · ")
}

export const clientLoader = async (args: Route.ClientLoaderArgs) => {
	const { staffId } = Params.assert(args.params)

	const page = args.context.get(loadQuery)<routeStaffQuery>(StaffQuery, {
		staffId,
	})
	const token = await cookieStore.get("anilist-token")

	return { canEdit: token != null, page, staffId }
}

export default function StaffRoute({
	loaderData,
}: Route.ComponentProps): ReactNode {
	const data = usePreloadedQuery(loaderData.page)
	const staff = data.Staff
	const name =
		staff?.name?.full ?? staff?.name?.native ?? String(loaderData.staffId)

	if (staff == null) {
		return (
			<LayoutBody>
				<LayoutPane>
					<Card variant="elevated">
						<Ariakit.Heading className="text-headline-md">
							{m.staff_not_found()}
						</Ariakit.Heading>
					</Card>
				</LayoutPane>
			</LayoutBody>
		)
	}

	const { credits, truncated } = collectCredits(staff)

	return (
		<>
			<title>{`Staff - ${name}`}</title>
			<LayoutBody>
				<LayoutPane>
					<Card variant="elevated">
						<div className="sticky top-0 z-50">
							<AppBar variant="large" className="sm:bg-surface-container-low">
								<AppBarTitle>
									<Breadcrumb>
										<BreadcrumbItem href=".">{name}</BreadcrumbItem>
									</Breadcrumb>
								</AppBarTitle>
							</AppBar>
						</div>
						<StaffSummary name={name} staff={staff} />
						<StaffCreditList
							canEdit={loaderData.canEdit}
							credits={credits}
							truncated={truncated}
						/>
					</Card>
				</LayoutPane>
			</LayoutBody>
		</>
	)
}

function StaffSummary({
	name,
	staff,
}: {
	name: string
	staff: StaffData
}): ReactNode {
	const occupations = staff.primaryOccupations?.filter((it) => it != null) ?? []

	return (
		<div className="flex items-center gap-4 p-4">
			{staff.image?.large ? (
				<img
					className="size-20 rounded-lg object-cover"
					src={staff.image.large}
					alt=""
					loading="lazy"
				/>
			) : null}
			<div className="flex min-w-0 flex-col gap-1">
				<Ariakit.Heading className="text-headline-sm text-balance">
					{name}
				</Ariakit.Heading>
				<span className="text-body-md text-on-surface-variant">
					{[...occupations, staff.languageV2].filter(Boolean).join(" · ")}
				</span>
			</div>
		</div>
	)
}

function StaffCreditList({
	canEdit,
	credits,
	truncated,
}: {
	canEdit: boolean
	credits: readonly StaffCredit[]
	truncated: boolean
}): ReactNode {
	const [hideOnList, setHideOnList] = useState(false)
	const { pathname } = useLocation()
	const composite = Ariakit.useCompositeStore({})

	const rows = hideOnList
		? credits.filter((credit) => !isOnList(credit))
		: credits

	const [ref, setRef] = useState<ComponentRef<"div"> | null>(null)

	const { totalSize, virtualItems, virtualizer } = useWindowVirtualizer({
		count: rows.length,
		estimateSize: () => 72,
		gap: 2,
		overscan: 10,
		scrollMargin: ref?.offsetTop ?? 0,
	})

	return (
		<>
			<div className="flex flex-wrap items-center gap-2 p-4">
				{canEdit ? null : (
					<A href={route_login({ redirect: pathname })} className={button()}>
						{m.login_to_edit()}
					</A>
				)}

				<Label className="flex items-center gap-2">
					<Checkbox
						checked={hideOnList}
						onChange={(event) => {
							setHideOnList(event.target.checked)
						}}
					/>
					{m.staff_hide_on_list()}
				</Label>

				<span
					className="text-body-md text-on-surface-variant"
					data-testid="staff-progress"
				>
					{m.staff_credits_count({ count: credits.length })}
				</span>
			</div>

			{truncated ? (
				<p
					className="text-body-md text-on-surface-variant px-4 pb-4"
					data-testid="staff-truncated"
				>
					{m.staff_credits_truncated({ count: credits.length })}
				</p>
			) : null}

			{credits.length === 0 ? (
				<p className="text-body-md text-on-surface-variant px-4 pb-4">
					{m.staff_empty()}
				</p>
			) : null}

			<div
				ref={setRef}
				style={{ height: `${totalSize}px`, position: "relative" }}
			>
				<List render={<Ariakit.Composite store={composite} />} lines="two">
					{virtualItems.map((virtualItem) => {
						const credit = rows[virtualItem.index]
						if (credit == null) {
							return null
						}

						const mediaId = Number(credit.media.id)
						const planned = credit.media.mediaListEntry
						const entry: MediaListItem_entry$key | null | undefined =
							credit.media.mediaListEntry?.MediaListItem_entry
						const media: MediaListItem_media$key =
							credit.media.MediaListItem_media

						return (
							<div
								key={mediaId}
								data-key={mediaId}
								ref={virtualizer.measureElement}
								data-index={virtualItem.index}
								className="absolute top-0 left-0 w-full"
								style={{
									transform: `translateY(${virtualItem.start - virtualizer.options.scrollMargin}px)`,
								}}
							>
								<MediaListItem
									first={virtualItem.index === 0}
									last={virtualItem.index === rows.length - 1}
									media={media}
									entry={entry}
									type={credit.media.type === "MANGA" ? "manga" : "anime"}
								>
									<Skeleton>
										<div className="flex shrink-0 items-center justify-end gap-2">
											{credit.sources.includes("VOICE") ? (
												<Badge data-testid="staff-credit-badge">
													{creditSourcesLabel(credit.sources)}
												</Badge>
											) : null}
											{planned?.status === "PLANNING" ? (
												<Badge data-testid="staff-planned-badge">
													{planned.private
														? m.staff_planned_private()
														: m.staff_planned()}
												</Badge>
											) : null}
											{entry == null && canEdit ? (
												<AddToPlanned mediaId={mediaId} />
											) : null}
										</div>
									</Skeleton>
								</MediaListItem>
							</div>
						)
					})}
				</List>
			</div>
		</>
	)
}

export function ErrorBoundary(): ReactNode {
	const error = useRouteError()

	if (isRouteErrorResponse(error)) {
		return (
			<LayoutBody>
				<LayoutPane>
					<Card variant="elevated">
						<Ariakit.Heading>Oops</Ariakit.Heading>
						<p>{error.data}</p>
					</Card>
				</LayoutPane>
			</LayoutBody>
		)
	}

	return (
		<LayoutBody>
			<LayoutPane>
				<Card variant="elevated">
					<Ariakit.Heading>Uh oh ...</Ariakit.Heading>
					<p className="text-body-md">{m.staff_not_found()}</p>
				</Card>
			</LayoutPane>
		</LayoutBody>
	)
}
