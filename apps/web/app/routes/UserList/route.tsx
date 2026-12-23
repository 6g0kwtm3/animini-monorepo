import { A } from "@animedes/a"
import { AppBar, AppBarTitle } from "@animedes/components/AppBar"
import { BreadcrumbItem } from "@animedes/components/Breadcrumb"
import { Icon } from "@animedes/components/Button"
import { button } from "@animedes/components/button.styles"
import { Card } from "@animedes/components/Card"
import { Checkbox, Radio } from "@animedes/components/Checkbox"
import { Label } from "@animedes/components/Label"
import { LayoutBody, LayoutPane } from "@animedes/components/Layout"
import {
	List,
	ListItem,
	ListItemContent,
	ListItemContentTitle,
	ListItemTrailingSupportingText,
	Subheader,
} from "@animedes/components/List"
import { Sheet, SheetBody } from "@animedes/components/Sheet"
import {
	Tabs,
	TabsList,
	TabsListItem,
	TabsPanel,
} from "@animedes/components/Tabs"
import { ExtraOutlet, ExtraOutlets } from "@animedes/extra-outlet"
import { precompileStyles } from "@animedes/unstyled"
import { CheckboxProvider, Group, GroupLabel } from "@ariakit/react"
import * as Ariakit from "@ariakit/react"
import { captureException } from "@sentry/react-router"
import { useState, type ReactNode } from "react"
import {
	Form,
	isRouteErrorResponse,
	Outlet,
	useLocation,
	useNavigate,
	useNavigation,
	useParams,
	useRouteError,
	useSubmit,
} from "react-router"
import { copySearchParams } from "~/lib/copySearchParams"
import {
	parseMediaListSort,
	parseMediaListSorts,
} from "~/lib/mediaListOrdering"
import { MediaListSort, type MediaListSortValue } from "~/lib/MediaListSort"
import { loadQuery, usePreloadedQuery } from "~/lib/Network"
import { m } from "~/lib/paraglide"
import MaterialSymbolsFilterList from "~icons/material-symbols/filter-list"
import MaterialSymbolsMoreHoriz from "~icons/material-symbols/more-horiz"
import MaterialSymbolsSearch from "~icons/material-symbols/search"
import MaterialSymbolsSort from "~icons/material-symbols/sort"

import { Typelist } from "./schema"
import { UserListTabs } from "./UserListTabs"

import type { Route } from "./+types/route"
import type { routeUserListTabsQuery as UserListTabsQueryOperation } from "~/gql/routeUserListTabsQuery.graphql"

function useOptimisticSearchParams(): URLSearchParams {
	const { search } = useOptimisticLocation()

	return new URLSearchParams(search)
}

function useOptimisticLocation() {
	let location = useLocation()
	const navigation = useNavigation()

	if (navigation.location?.pathname === location.pathname) {
		location = navigation.location
	}
	return location
}

import ReactRelay from "react-relay"
const { graphql } = ReactRelay

const UserListTabsQuery = graphql`
	query routeUserListTabsQuery($userName: String!, $type: MediaType!)
	@raw_response_type
	@throwOnFieldError {
		...UserListTabs_query @alias
	}
`

export const clientLoader = (args: Route.ClientLoaderArgs) => {
	const typelist = Typelist.assert(args.params.typelist)

	return {
		UserListTabsQuery: args.context.get(loadQuery)<UserListTabsQueryOperation>(
			UserListTabsQuery,
			{
				userName: args.params.userName,
				type: ({ animelist: "ANIME", mangalist: "MANGA" } as const)[typelist],
			}
		),
	}
}

function Actions(): ReactNode {
	return (
		<>
			<Icon label={{ kind: "ariakit-tooltip", value: m.filter() }}>
				<MaterialSymbolsSearch />
			</Icon>
			<FilterButton />
			<SortButton />
			<Icon label={{ kind: "ariakit-tooltip", value: m.more() }}>
				<MaterialSymbolsMoreHoriz />
			</Icon>
		</>
	)
}

function Title({ params }: Route.ComponentProps): ReactNode {
	return (
		<>
			<BreadcrumbItem href=".">
				{params.typelist === "animelist" ? "Anime list" : "Manga list"}
			</BreadcrumbItem>
			<ExtraOutlet id="title" />
		</>
	)
}

export default function Filters(props: Route.ComponentProps): ReactNode {
	const { loaderData } = props

	const params = useParams()

	const data = usePreloadedQuery(loaderData.UserListTabsQuery)

	const sheet = useOptimisticSearchParams().get("sheet")

	return (
		<ExtraOutlets title={<Title {...props} />} actions={<Actions />}>
			<div className="flex flex-col gap-4">
				<Tabs selectedId={String(params.selected)}>
					<div className="bg-surface sm:bg-surface-container-low sticky top-0 z-50 grid">
						<AppBar variant="large" className="sm:bg-surface-container-low">
							<Icon
								label={{ kind: "ariakit-tooltip", value: m.show_list_search() }}
							>
								<MaterialSymbolsSearch />
							</Icon>
							<AppBarTitle>
								{params.typelist === "animelist" ? "Anime list" : "Manga list"}
							</AppBarTitle>
							<div className="flex-1" />
							<SortButton />
							<FilterButton />
							<Icon
								label={{
									kind: "ariakit-tooltip",
									value: m.show_more_options(),
								}}
							>
								<MaterialSymbolsMoreHoriz />
							</Icon>
						</AppBar>
						<UserListTabs queryKey={data.UserListTabs_query} />
					</div>
					<TabsPanel tabId={params.selected} className="flex flex-col gap-4">
						<Ariakit.HeadingLevel>
							<Outlet />
						</Ariakit.HeadingLevel>
					</TabsPanel>
				</Tabs>
			</div>
			{sheet === "sort" ? <SortSheet /> : null}
		</ExtraOutlets>
	)
}

function SortButton() {
	const { pathname } = useLocation()

	const searchParams = useOptimisticSearchParams()

	searchParams.delete("sheet")

	const sortParams = copySearchParams(searchParams)
	sortParams.set("sheet", "sort")

	const sorted = searchParams.has("sort")

	return (
		<Icon
			className={sorted ? "text-tertiary" : undefined}
			label={{ kind: "ariakit-tooltip", value: m.sort() }}
			render={<A href={{ search: `?${sortParams}`, pathname }}></A>}
		>
			<MaterialSymbolsSort />
		</Icon>
	)
}

function FilterButton() {
	const { pathname } = useLocation()

	const searchParams = useOptimisticSearchParams()

	searchParams.delete("filter")

	const filterParams = copySearchParams(searchParams)
	filterParams.append("sheet", "filter")

	return (
		<Icon
			className={`md:hidden${searchParams.size !== 0 ? "text-tertiary" : ""}`}
			label={{ kind: "ariakit-tooltip", value: "Show list filters" }}
			render={<A href={{ search: `?${filterParams}`, pathname }}></A>}
		>
			<MaterialSymbolsFilterList />
		</Icon>
	)
}

// oxlint-disable-next-line no-unused-vars
function Filter() {
	const { pathname } = useLocation()

	const navigate = useNavigate()
	const searchParams = useOptimisticSearchParams()
	const submit = useSubmit()

	const sheet = searchParams.get("sheet")
	const filter = sheet === "filter"
	const sort = sheet === "sort"
	searchParams.delete("sheet")

	const filterParams = copySearchParams(searchParams)
	filterParams.set("sheet", "filter")

	const sortParams = copySearchParams(searchParams)
	sortParams.set("sheet", "sort")

	return (
		<Form
			replace
			action={pathname}
			onChange={(e) => {
				void submit(e.currentTarget, {})
			}}
		>
			{sheet ? <input type="hidden" name="sheet" value={sheet} /> : null}
			<Sheet
				open={filter || sort}
				onClose={() => {
					void navigate({ search: `?${searchParams}` })
				}}
			>
				<Tabs selectedId={sheet}>
					<TabsList
						grow
						className="bg-surface-container-low sticky top-0 z-10 rounded-t-xl"
					>
						<TabsListItem
							id="filter"
							render={<A href={`?${filterParams}`}></A>}
						>
							{m.filter()}
						</TabsListItem>
						<TabsListItem id="sort" render={<A href={`?${sortParams}`}></A>}>
							Sort
						</TabsListItem>
					</TabsList>

					<TabsPanel tabId={sheet}>
						<SheetBody>
							{filter ? <SheetFilter /> : null}
							{sort ? <SheetSort /> : null}
						</SheetBody>
					</TabsPanel>
				</Tabs>
			</Sheet>
		</Form>
	)
}

/**
 * Sort sheet, opened from the app bar (`?sheet=sort`). Each option appends to
 * the `?sort=` chain, so the list orders by the first sort picked and falls
 * back to the next one on ties; the sheet stays open to add or drop one, and
 * the position number shows which sort decides first.
 */
function SortSheet() {
	const { pathname } = useLocation()
	const navigate = useNavigate()
	const params = useParams<"typelist">()
	const searchParams = useOptimisticSearchParams()

	searchParams.delete("sheet")

	const options =
		params.typelist === "animelist" ? ANIME_SORT_OPTIONS : MANGA_SORT_OPTIONS

	const requested = parseMediaListSorts(searchParams.getAll("sort"))

	// Two toggles in one frame would both read the same URL state, so the chain
	// in flight is what the next toggle builds on; it is reset whenever the URL
	// catches up.
	const [selection, setSelection] = useState({
		chain: requested,
		settled: requested.join("&"),
	})
	if (selection.settled !== requested.join("&")) {
		setSelection({ chain: requested, settled: requested.join("&") })
	}

	// The chain travels through state, not the URL, so a navigation still in
	// flight cannot bounce a click back to an older chain.
	const withChain = (sorts: readonly MediaListSortValue[], sheet?: string) => {
		const next = copySearchParams(searchParams)
		next.delete("sort")
		for (const sort of sorts) {
			next.append("sort", sort)
		}
		if (sheet == null) {
			next.delete("sheet")
		} else {
			next.set("sheet", sheet)
		}
		return next
	}

	const toggle = (value: MediaListSortValue) => {
		const next = selection.chain.includes(value)
			? selection.chain.filter((sort) => sort !== value)
			: [...selection.chain, value]
		setSelection({ chain: next, settled: selection.settled })
		void navigate({ pathname, search: `?${withChain(next, "sort")}` })
	}

	const close = () => {
		void navigate({ pathname, search: `?${withChain(selection.chain)}` })
	}

	return (
		<Sheet onClose={close} open>
			<SheetBody>
				<Group>
					<Subheader lines="one" render={<GroupLabel />} className="-mb-2">
						{m.sort()}
					</Subheader>
					<List lines="one" render={<div />}>
						{Object.entries(options).flatMap(([key, label], index) => {
							const value = parseMediaListSort(key)
							if (value == null) {
								return []
							}
							const position = selection.chain.indexOf(value)
							return [
								<ListItem
									key={key}
									data-key={key}
									first={index === 0}
									last={false}
									render={<Label />}
								>
									<Checkbox
										checked={position !== -1}
										name="sort"
										onChange={() => {
											toggle(value)
										}}
										value={key}
									/>
									<ListItemContent>
										<ListItemContentTitle>{label}</ListItemContentTitle>
									</ListItemContent>
									{position === -1 ? null : (
										<ListItemTrailingSupportingText data-testid="sort-position">
											{position + 1}
										</ListItemTrailingSupportingText>
									)}
								</ListItem>,
							]
						})}
						<ListItem
							first={false}
							last={false}
							render={<A href={{ pathname, search: `?${withChain([])}` }} />}
						>
							<ListItemContent>
								<ListItemContentTitle>{m.default_order()}</ListItemContentTitle>
							</ListItemContent>
						</ListItem>
						<ListItem
							first={false}
							last
							render={
								<A
									href={{ pathname, search: `?${withChain(selection.chain)}` }}
								/>
							}
						>
							<ListItemContent>
								<ListItemContentTitle>{m.done()}</ListItemContentTitle>
							</ListItemContent>
						</ListItem>
					</List>
				</Group>
			</SheetBody>
		</Sheet>
	)
}

function SheetSort() {
	const searchParams = useOptimisticSearchParams()

	const params = useParams<"typelist">()

	const lines = "one"

	return (
		<Group>
			<Subheader lines={lines} render={<GroupLabel />} className="-mb-2">
				Sort
			</Subheader>
			<List lines={"one"} render={<div />}>
				<CheckboxProvider value={searchParams.getAll("sort")}>
					{Object.entries(
						params.typelist === "animelist"
							? ANIME_SORT_OPTIONS
							: MANGA_SORT_OPTIONS
					).map(([value, label], i, arr) => {
						return (
							<ListItem
								first={i === 0}
								last={i === arr.length - 1}
								render={<Label />}
								key={value}
								data-key={value}
							>
								<Radio name="sort" value={value} />
								<ListItemContent>
									<ListItemContentTitle>{label}</ListItemContentTitle>
								</ListItemContent>
							</ListItem>
						)
					})}
				</CheckboxProvider>
			</List>
		</Group>
	)
}

function SheetFilter() {
	const searchParams = useOptimisticSearchParams()

	const params = useParams<"typelist">()

	const lines = "one"
	return (
		<>
			<Group>
				<Subheader lines={lines} render={<GroupLabel />}>
					Status
				</Subheader>
				<List
					render={<div />}
					lines="one"
					style={precompileStyles({ marginTop: "-.5rem" })}
				>
					<CheckboxProvider value={searchParams.getAll("status")}>
						{Object.entries(
							params.typelist === "animelist"
								? ANIME_STATUS_OPTIONS
								: MANGA_STATUS_OPTIONS
						).map(([value, label], i, arr) => {
							return (
								<ListItem
									first={i === 0}
									last={i === arr.length - 1}
									render={<Label />}
									key={value}
									data-key={value}
								>
									<Checkbox name="status" value={value} />
									<div className="col-span-2 col-start-2">
										<ListItemContentTitle>{label}</ListItemContentTitle>
									</div>
								</ListItem>
							)
						})}
					</CheckboxProvider>
				</List>
			</Group>
			<Group>
				<Subheader lines={lines} render={<GroupLabel />}>
					Format
				</Subheader>
				<List
					render={<div />}
					lines="one"
					style={precompileStyles({ marginTop: "-.5rem" })}
				>
					<CheckboxProvider value={searchParams.getAll("format")}>
						{Object.entries(
							params.typelist === "animelist"
								? ANIME_FORMAT_OPTIONS
								: MANGA_FORMAT_OPTIONS
						).map(([value, label], i, arr) => {
							return (
								<ListItem
									first={i === 0}
									last={i === arr.length - 1}
									render={<Label />}
									key={value}
									data-key={value}
								>
									<Checkbox name="format" value={value} />
									<ListItemContent>
										<ListItemContentTitle>{label}</ListItemContentTitle>
									</ListItemContent>
								</ListItem>
							)
						})}
					</CheckboxProvider>
				</List>
			</Group>
			<Group>
				<Subheader lines={lines} render={<GroupLabel />}>
					Progress
				</Subheader>
				<List
					render={<div />}
					lines="one"
					style={precompileStyles({ marginTop: "-.5rem" })}
				>
					<CheckboxProvider value={searchParams.getAll("progress")}>
						{Object.entries(
							params.typelist === "animelist"
								? ANIME_PROGRESS_OPTIONS
								: MANGA_PROGRESS_OPTIONS
						).map(([value, label], i, arr) => {
							return (
								<ListItem
									first={i === 0}
									last={i === arr.length - 1}
									render={<Label />}
									key={value}
									data-key={value}
								>
									<Checkbox name="progress" value={value} />
									<ListItemContent>
										<ListItemContentTitle>{label}</ListItemContentTitle>
									</ListItemContent>
								</ListItem>
							)
						})}
					</CheckboxProvider>
				</List>
			</Group>
		</>
	)
}

export type ReadonlyURLSearchParams = Omit<
	URLSearchParams,
	"append" | "delete" | "set" | "sort"
>

const ANIME_STATUS_OPTIONS = {
	"MediaStatus.Finished": m.media_status_finished(),
	"MediaStatus.Releasing": m.media_status_releasing(),
	"MediaStatus.NotYetReleased": m.media_status_not_yet_released(),
	"MediaStatus.Cancelled": m.media_status_cancelled(),
}

const MANGA_STATUS_OPTIONS = {
	"MediaStatus.Finished": m.media_status_finished(),
	"MediaStatus.Releasing": m.media_status_releasing(),
	"MediaStatus.Hiatus": m.media_status_hiatus(),
	"MediaStatus.NotYetReleased": m.media_status_not_yet_released(),
	"MediaStatus.Cancelled": m.media_status_cancelled(),
}

const ANIME_FORMAT_OPTIONS = {
	"MediaFormat.Tv": m.media_format_tv(),
	"MediaFormat.TvShort": m.media_format_tv_short(),
	"MediaFormat.Movie": m.media_format_movie(),
	"MediaFormat.Special": m.media_format_special(),
	"MediaFormat.Ova": m.media_format_ova(),
	"MediaFormat.Ona": m.media_format_ona(),
	"MediaFormat.Music": m.media_format_music(),
}

const ANIME_PROGRESS_OPTIONS = { UNSEEN: "Unwatched", STARTED: "Started" }

const MANGA_PROGRESS_OPTIONS = { UNSEEN: "Unread", STARTED: "Started" }

const ANIME_SORT_OPTIONS = {
	[MediaListSort.TitleEnglish]: m.media_sort_title(),
	[MediaListSort.ScoreDesc]: m.media_sort_score(),
	[MediaListSort.ProgressDesc]: m.media_sort_progress(),
	[MediaListSort.UpdatedTimeDesc]: m.media_sort_last_updated(),
	[MediaListSort.IdDesc]: m.media_sort_last_added(),
	[MediaListSort.StartedOnDesc]: m.media_sort_start_date(),
	[MediaListSort.FinishedOnDesc]: m.media_sort_completed_date(),
	[MediaListSort.StartDateDesc]: m.media_sort_release_date(),
	[MediaListSort.AvgScore]: m.media_sort_avg_score(),
	[MediaListSort.PopularityDesc]: m.media_sort_popularity(),
	[MediaListSort.RecommendedAuthors]: m.media_sort_recommended_authors(),
	[MediaListSort.RecommendedSequels]: m.media_sort_recommended_sequels(),
}

const MANGA_SORT_OPTIONS = { ...ANIME_SORT_OPTIONS }

const MANGA_FORMAT_OPTIONS = {
	"MediaFormat.Manga": m.media_format_manga(),
	"MediaFormat.Novel": m.media_format_novel(),
	"MediaFormat.OneShot": m.media_format_one_shot(),
}

export function ErrorBoundary(): ReactNode {
	const error = useRouteError()
	const location = useLocation()

	// when true, this is what used to go to `CatchBoundary`
	if (isRouteErrorResponse(error)) {
		return (
			<ExtraOutlets>
				<LayoutBody>
					<LayoutPane>
						<div>
							<Ariakit.Heading>Oops</Ariakit.Heading>
							<p>Status: {error.status}</p>
							<p>{error.data}</p>
							<A href={location} className={button()}>
								Try again
							</A>
						</div>
					</LayoutPane>
				</LayoutBody>
			</ExtraOutlets>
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
		<ExtraOutlets>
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
					</Card>
				</LayoutPane>
			</LayoutBody>
		</ExtraOutlets>
	)
}
