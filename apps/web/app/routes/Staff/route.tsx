import { A } from "@animedes/a"
import { AppBar, AppBarTitle } from "@animedes/components/AppBar"
import { Badge } from "@animedes/components/Badge"
import { Breadcrumb, BreadcrumbItem } from "@animedes/components/Breadcrumb"
import { Button } from "@animedes/components/Button"
import { button } from "@animedes/components/button.styles"
import { Card } from "@animedes/components/Card"
import { Checkbox } from "@animedes/components/Checkbox"
import { Label } from "@animedes/components/Label"
import { LayoutBody, LayoutPane } from "@animedes/components/Layout"
import { List } from "@animedes/components/List"
import { Skeleton } from "@animedes/components/Skeleton"
import * as Ariakit from "@ariakit/react"
import {
	useCallback,
	useEffect,
	useRef,
	useState,
	useTransition,
	type ReactNode,
} from "react"
import ReactRelay from "react-relay"
import { isRouteErrorResponse, useLocation, useRouteError } from "react-router"
import {
	createOperationDescriptor,
	getRequest,
	type Disposable,
} from "relay-runtime"
import { MediaListItem } from "~/lib/entry/MediaListItem"
import environment, {
	loadQuery,
	usePreloadedQuery,
	useQueryLoader,
	type NodeAndQueryFragment,
} from "~/lib/Network"
import { m } from "~/lib/paraglide"
import { route_login } from "~/lib/route"

import { AddToPlanned } from "./AddToPlanned"
import { Params } from "./schema"

import type { Route } from "./+types/route"
import type { MediaListItem_entry$key } from "~/gql/MediaListItem_entry.graphql"
import type { MediaListItem_media$key } from "~/gql/MediaListItem_media.graphql"
import type {
	routeStaffQuery,
	routeStaffQuery$data,
} from "~/gql/routeStaffQuery.graphql"
import type {
	staffCreditsQuery,
	staffCreditsQuery$data,
} from "~/gql/staffCreditsQuery.graphql"

const { graphql } = ReactRelay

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
		}
	}
`

/**
 * Both credit connections cap a page at 25 and take a page number, so `load
 * more` reads the next page of each. A staff member's later pages are rarely
 * reached, and one page of an exhausted connection costs nothing.
 */
const StaffCreditsQuery = graphql`
	query staffCreditsQuery($staffId: Int!, $page: Int!)
	@raw_response_type
	@throwOnFieldError {
		Staff(id: $staffId) {
			staffMedia(page: $page, perPage: 25, sort: [POPULARITY_DESC]) {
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
			characterMedia(page: $page, perPage: 25, sort: [POPULARITY_DESC]) {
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

type CreditsData = staffCreditsQuery$data["Staff"]

type CreditsConnection = NonNullable<NonNullable<CreditsData>["staffMedia"]>

type StaffCreditNode = NonNullable<
	NonNullable<CreditsConnection["nodes"]>[number]
>

interface StaffCredit {
	media: StaffCreditNode
	sources: readonly CreditSource[]
}

interface LoadedPage {
	page: number
	staff: CreditsData
}

/** Both connections the query reads, in the order the merge should read them. */
function creditPages(
	staff: CreditsData
): readonly (readonly [CreditsConnection["nodes"], CreditSource])[] {
	return [
		[staff?.staffMedia?.nodes, "PRODUCTION"],
		[staff?.characterMedia?.nodes, "VOICE"],
	]
}

function collectCredits(pages: readonly LoadedPage[]): readonly StaffCredit[] {
	const byMediaId = new Map<number, StaffCredit>()

	for (const page of pages) {
		for (const [nodes, source] of creditPages(page.staff)) {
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
	}

	return byMediaId
		.values()
		.toArray()
		.toSorted((a, b) => (b.media.popularity ?? 0) - (a.media.popularity ?? 0))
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

/**
 * The loader releases a page as soon as the next one arrives, and the appended
 * rows still read their media out of the store, so each page is retained until
 * the route unmounts.
 */
function useKeptPages(staffId: number): (page: number) => void {
	const kept = useRef<Disposable[]>([])

	useEffect(
		() => () => {
			for (const disposable of kept.current) {
				disposable.dispose()
			}
		},
		[]
	)

	return useCallback(
		(page: number) => {
			void kept.current.push(
				environment.retain(
					createOperationDescriptor(getRequest(StaffCreditsQuery), {
						page,
						staffId,
					})
				)
			)
		},
		[staffId]
	)
}

export const clientLoader = async (args: Route.ClientLoaderArgs) => {
	const { staffId } = Params.assert(args.params)

	const staff = args.context.get(loadQuery)<routeStaffQuery>(StaffQuery, {
		staffId,
	})
	const credits = args.context.get(loadQuery)<staffCreditsQuery>(
		StaffCreditsQuery,
		{ page: 1, staffId }
	)
	const token = await cookieStore.get("anilist-token")

	return { canEdit: token != null, credits, staff, staffId }
}

export default function StaffRoute({
	loaderData,
}: Route.ComponentProps): ReactNode {
	const data = usePreloadedQuery(loaderData.staff)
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
						<StaffCredits
							canEdit={loaderData.canEdit}
							firstPage={loaderData.credits}
							staffId={loaderData.staffId}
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

function StaffCredits({
	canEdit,
	firstPage,
	staffId,
}: {
	canEdit: boolean
	firstPage: NodeAndQueryFragment<staffCreditsQuery>
	staffId: number
}): ReactNode {
	const [nodeAndQuery, loadQuery] = useQueryLoader<staffCreditsQuery>(
		StaffCreditsQuery,
		firstPage[1]
	)

	return nodeAndQuery == null ? null : (
		<CreditList
			canEdit={canEdit}
			loadQuery={loadQuery}
			nodeAndQuery={nodeAndQuery}
			staffId={staffId}
		/>
	)
}

function CreditList({
	canEdit,
	loadQuery,
	nodeAndQuery,
	staffId,
}: {
	canEdit: boolean
	loadQuery: ReturnType<typeof useQueryLoader<staffCreditsQuery>>[1]
	nodeAndQuery: NodeAndQueryFragment<staffCreditsQuery>
	staffId: number
}): ReactNode {
	const staff = usePreloadedQuery(nodeAndQuery).Staff
	const page = nodeAndQuery[1].variables.page
	const keepPage = useKeptPages(staffId)
	const [pages, setPages] = useState<readonly LoadedPage[]>(() => [
		{ page, staff },
	])
	const [isPending, startTransition] = useTransition()
	const [hideOnList, setHideOnList] = useState(false)
	const { pathname } = useLocation()
	const composite = Ariakit.useCompositeStore({})

	// Each load hands over a fresh page, and every store update hands over a fresh
	// read of the current one, so the last entry is replaced rather than appended
	// twice. Adjusting it here keeps the latest markup on screen while it settles.
	const latest = pages.at(-1)
	const current =
		latest?.page === page && latest.staff === staff
			? pages
			: [...pages.filter((loaded) => loaded.page !== page), { page, staff }]

	if (current !== pages) {
		setPages(current)
	}

	const credits = collectCredits(current)
	const newest = current.at(-1)
	const hasMore =
		newest?.staff?.staffMedia?.pageInfo?.hasNextPage === true
		|| newest?.staff?.characterMedia?.pageInfo?.hasNextPage === true

	const rows = hideOnList
		? credits.filter((credit) => !isOnList(credit))
		: credits

	const loadMore = () => {
		keepPage(page)
		startTransition(() => {
			loadQuery({ page: page + 1, staffId })
		})
	}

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

			{credits.length === 0 ? (
				<p className="text-body-md text-on-surface-variant px-4 pb-4">
					{m.staff_empty()}
				</p>
			) : null}

			<List render={<Ariakit.Composite store={composite} />} lines="two">
				{rows.map((credit, index) => {
					const mediaId = Number(credit.media.id)
					const planned = credit.media.mediaListEntry
					const entry: MediaListItem_entry$key | null | undefined =
						credit.media.mediaListEntry?.MediaListItem_entry
					const media: MediaListItem_media$key =
						credit.media.MediaListItem_media

					return (
						<MediaListItem
							key={mediaId}
							data-key={mediaId}
							first={index === 0}
							last={index === rows.length - 1}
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
					)
				})}
			</List>

			{hasMore ? (
				<div className="flex justify-center p-4">
					<form action={loadMore}>
						<Button type="submit" variant="tonal" disabled={isPending}>
							{m.staff_load_more()}
						</Button>
					</form>
				</div>
			) : null}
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
