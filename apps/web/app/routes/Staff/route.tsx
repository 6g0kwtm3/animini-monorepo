import { A } from "@animedes/a"
import { AppBar, AppBarTitle } from "@animedes/components/AppBar"
import { Breadcrumb, BreadcrumbItem } from "@animedes/components/Breadcrumb"
import { Button } from "@animedes/components/Button"
import { button } from "@animedes/components/button.styles"
import { Card } from "@animedes/components/Card"
import { Checkbox } from "@animedes/components/Checkbox"
import { Label } from "@animedes/components/Label"
import { LayoutBody, LayoutPane } from "@animedes/components/Layout"
import { List } from "@animedes/components/List"
import * as Ariakit from "@ariakit/react"
import { captureException } from "@sentry/react-router"
import { useState, type ComponentRef, type ReactNode } from "react"
import ReactRelay from "react-relay"
import {
	Form,
	isRouteErrorResponse,
	useLocation,
	useRouteError,
	useSearchParams,
	useSubmit,
} from "react-router"
import { MediaListItem } from "~/lib/entry/MediaListItem"
import {
	loadQuery,
	type LoadPage,
	useFragment,
	usePreloadedQuery,
	useQueryLoader,
} from "~/lib/Network"
import { m } from "~/lib/paraglide"
import { useWindowVirtualizer } from "~/lib/use-window-virtualizer"

import { Params } from "./schema"

import type { Route } from "./+types/route"
import type { MediaListItem_entry$key } from "~/gql/MediaListItem_entry.graphql"
import type { MediaListItem_media$key } from "~/gql/MediaListItem_media.graphql"
import type { routeStaffQuery } from "~/gql/routeStaffQuery.graphql"
import type { StaffCreditList_staff$data } from "~/gql/StaffCreditList_staff.graphql"
import type { StaffCreditList_staff$key } from "~/gql/StaffCreditList_staff.graphql"
import type { StaffRoute_staff$key } from "~/gql/StaffRoute_staff.graphql"
import type { StaffSummary_staff$key } from "~/gql/StaffSummary_staff.graphql"

const { graphql } = ReactRelay

/**
 * `$onList` and `$page` are declared once on the operation and read straight
 * from the fragment below: a fragment may use the operation's variables, it
 * just may not declare its own. AniList then leaves out the media the viewer
 * already lists, and hands back one page of what is left.
 */
const StaffQuery = graphql`
	query routeStaffQuery($staffId: Int!, $onList: Boolean, $page: Int)
	@raw_response_type
	@throwOnFieldError {
		Staff(id: $staffId) {
			id
			...StaffRoute_staff @alias
		}
	}
`

// Keep this in step with the perPage the query asks for.
const PER_PAGE = 25

export const clientLoader = (args: Route.ClientLoaderArgs) => {
	const { staffId } = Params.assert(args.params)
	// "on" is what the checkbox submits; anything else means no filter.
	const onList = args.url.searchParams.get("hideOnList") === "on" ? false : null

	return {
		page: args.context.get(loadQuery)<routeStaffQuery>(StaffQuery, {
			staffId,
			onList,
			page: 1,
		}),
		staffId,
	}
}

export default function StaffRoute({
	loaderData,
}: Route.ComponentProps): ReactNode {
	// The page the loader fetched becomes a slot the list can ask again for.
	const [answer, loadPage] = useQueryLoader<routeStaffQuery>(
		StaffQuery,
		loaderData.page
	)
	const data = usePreloadedQuery(answer)
	const staff = useFragment<StaffRoute_staff$key>(
		graphql`
			fragment StaffRoute_staff on Staff @throwOnFieldError {
				name @required(action: LOG) {
					userPreferred @required(action: LOG)
				}
				...StaffSummary_staff @alias
				...StaffCreditList_staff @alias
			}
		`,
		data.Staff?.StaffRoute_staff
	)
	const name = staff?.name.userPreferred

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
						<StaffSummary staff={staff.StaffSummary_staff} />
						<StaffCreditList
							staff={staff.StaffCreditList_staff}
							staffId={loaderData.staffId}
							loadPage={loadPage}
						/>
					</Card>
				</LayoutPane>
			</LayoutBody>
		</>
	)
}

function StaffSummary({
	staff: staffKey,
}: {
	staff: StaffSummary_staff$key
}): ReactNode {
	const staff = useFragment(
		graphql`
			fragment StaffSummary_staff on Staff @throwOnFieldError {
				name @required(action: LOG) {
					userPreferred @required(action: LOG)
				}
				image {
					large
				}
				languageV2
				primaryOccupations
			}
		`,
		staffKey
	)

	if (staff == null) {
		return null
	}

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
					{staff.name.userPreferred}
				</Ariakit.Heading>
				<span className="text-body-md text-on-surface-variant">
					{[...occupations, staff.languageV2].filter(Boolean).join(" · ")}
				</span>
			</div>
		</div>
	)
}

type CreditConnection = Exclude<
	StaffCreditList_staff$data["staffMedia"],
	null | undefined
>
/** One media credit, as the query hands it over. */
type Credit = Exclude<
	NonNullable<CreditConnection["nodes"]>[number],
	null | undefined
>

/**
 * How far the reader has clicked, and the credits those pages showed. The
 * query only ever holds one page, so the earlier pages are kept here.
 */
interface Loaded {
	page: number
	rows: readonly Credit[]
	seen: Set<string>
}

interface StaffCreditListProps {
	staff: StaffCreditList_staff$key
	staffId: number
	loadPage: LoadPage<routeStaffQuery>
}

function StaffCreditList({
	staff: staffKey,
	staffId,
	loadPage,
}: StaffCreditListProps): ReactNode {
	const staff = useFragment(
		graphql`
			fragment StaffCreditList_staff on Staff @throwOnFieldError {
				staffMedia(onList: $onList, page: $page, perPage: 25, sort: [ID_DESC]) {
					nodes {
						id
						type
						mediaListEntry {
							...MediaListItem_entry @alias
						}
						...MediaListItem_media @alias
					}
				}
			}
		`,
		staffKey
	)
	const credits = staff.staffMedia?.nodes?.filter((node) => node != null) ?? []
	const [searchParams] = useSearchParams()
	const hideOnList = searchParams.get("hideOnList") === "on"
	const composite = Ariakit.useCompositeStore({})

	const [loaded, setLoaded] = useState<Loaded>({
		page: 1,
		rows: [],
		seen: new Set(),
	})

	// The page in the query may already be counted above, while the next one
	// is still on its way; only the credits nobody has seen belong in the list.
	const fresh = credits.filter((credit) => !loaded.seen.has(credit.id))
	const shown = [...loaded.rows, ...fresh]

	const [ref, setRef] = useState<ComponentRef<"div"> | null>(null)

	const { totalSize, virtualItems, virtualizer } = useWindowVirtualizer({
		count: shown.length,
		estimateSize: () => 72,
		gap: 2,
		overscan: 10,
		scrollMargin: ref?.offsetTop ?? 0,
	})

	const submit = useSubmit()

	// A short page is the last page, and a page already counted above means
	// the next one is on its way, so either case leaves nothing to load yet.
	const canLoadMore = credits.length === PER_PAGE && fresh.length !== 0

	const loadMore = () => {
		if (!canLoadMore) {
			return
		}

		setLoaded((state) => ({
			page: state.page + 1,
			rows: [...state.rows, ...fresh],
			seen: new Set([...state.seen, ...fresh.map((credit) => credit.id)]),
		}))
		loadPage({
			staffId,
			onList: hideOnList ? false : null,
			page: loaded.page + 1,
		})
	}

	return (
		<>
			<div className="flex flex-wrap items-center gap-2 p-4">
				<Form
					method="get"
					onChange={(e) => {
						void submit(e.currentTarget)
					}}
				>
					<Label className="flex items-center gap-2">
						<Checkbox name="hideOnList" defaultChecked={hideOnList} />
						{m.staff_hide_on_list()}
					</Label>
				</Form>

				<span
					className="text-body-md text-on-surface-variant"
					data-testid="staff-progress"
				>
					{m.staff_credits_count({ count: shown.length })}
				</span>

				<Button disabled={!canLoadMore} onClick={loadMore}>
					{m.staff_load_more()}
				</Button>
			</div>

			{shown.length === 0 ? (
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
						const credit = shown[virtualItem.index]
						if (credit == null) {
							return null
						}

						const mediaId = Number(credit.id)
						const entry: MediaListItem_entry$key | null | undefined =
							credit.mediaListEntry?.MediaListItem_entry
						const media: MediaListItem_media$key = credit.MediaListItem_media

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
									last={virtualItem.index === shown.length - 1}
									media={media}
									entry={entry}
									type={credit.type === "MANGA" ? "manga" : "anime"}
								/>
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
	const location = useLocation()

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

	void captureException(error)
	// Don't forget to typecheck with your own logic.
	// Any value can be thrown, not just errors!
	let errorMessage = "Unknown error"
	if (Error.isError(error)) {
		errorMessage = error.message || errorMessage
	}

	return (
		<LayoutBody>
			<LayoutPane>
				<Card
					variant="elevated"
					className="bg-error-container text-on-error-container m-4"
				>
					<Ariakit.Heading className="text-headline-md text-balance">
						Uh oh ...
					</Ariakit.Heading>
					<p className="text-headline-sm">Something went wrong.</p>
					<pre className="text-body-md overflow-auto">{errorMessage}</pre>
					<A href={location} className={button()}>
						Try again
					</A>
				</Card>
			</LayoutPane>
		</LayoutBody>
	)
}
