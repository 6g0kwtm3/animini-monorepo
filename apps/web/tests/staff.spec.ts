import { expect } from "@playwright/test"
import { HttpResponse } from "msw"

import { anilist, SuccessHandler, test } from "./fixtures"
import { StaffPage } from "./pages/StaffPage"

type MediaType = "ANIME" | "MANGA"

const STAFF_ID = 7
const STAFF_NAME = "Hayao Miyazaki"

const FRIEREN = { id: 1, title: "Sousou no Frieren" }
const BERSERK = { id: 2, title: "Berserk" }

/** A real image, without reaching for the network. */
const COVER =
	"data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"

const STAFF = {
	id: String(STAFF_ID),
	name: { userPreferred: STAFF_NAME },
	image: { large: COVER },
	languageV2: "Japanese",
	primaryOccupations: ["Director"],
}

interface CreditArgs {
	id: number
	onList?: boolean
	title: string
	type: MediaType
}

function credit({ id, onList, title, type }: CreditArgs) {
	return {
		id: String(id),
		type,
		status: "FINISHED",
		episodes: 12,
		chapters: null,
		nextAiringEpisode: null,
		title: { userPreferred: title },
		coverImage: { color: null, extraLarge: COVER, large: COVER, medium: COVER },
		mediaListEntry:
			onList === true
				? {
						id: `9${id}`,
						private: false,
						progress: 0,
						score: 0,
						media: {
							id: String(id),
							type,
							status: "FINISHED",
							episodes: 12,
							chapters: null,
							duration: 24,
							nextAiringEpisode: null,
						},
					}
				: null,
	}
}

/** What AniList returns once `onList: false` filters out the viewer's list. */
function offListPayload() {
	return {
		...STAFF,
		staffMedia: { nodes: [credit({ ...BERSERK, type: "MANGA" })] },
	}
}

/** The one query reads the first page of staffMedia. */
function staffPayload() {
	return {
		...STAFF,
		staffMedia: {
			nodes: [
				// Frieren is already on the viewer's list, so it is dimmed but still listed.
				credit({ ...FRIEREN, type: "ANIME", onList: true }),
				credit({ ...BERSERK, type: "MANGA" }),
			],
		},
	}
}

test("listing the first page of staff credits", async ({
	newPage,
	worker,
	goto,
}) => {
	worker.use(
		anilist.query("routeStaffQuery", () =>
			HttpResponse.json({ data: { Staff: staffPayload() } })
		),
		SuccessHandler
	)
	await using page = await newPage()
	await goto(page, `/staff/${STAFF_ID}`)

	const staffPage = await StaffPage.new(page)

	await expect(staffPage.progress).toHaveText("2 media")
	await expect(staffPage.credits).toHaveCount(2)
	await expect(page.getByText(FRIEREN.title)).toBeVisible()
	await expect(page.getByText(BERSERK.title)).toBeVisible()
})

test("hiding media already on the viewer's list", async ({
	newPage,
	worker,
	goto,
}) => {
	// Whether the page asked the server to filter, in order, so a missing reload is visible.
	const seen: boolean[] = []

	worker.use(
		anilist.query("routeStaffQuery", (args) => {
			const filter = args.variables.onList === false
			void seen.push(filter)

			return HttpResponse.json({
				data: { Staff: filter ? offListPayload() : staffPayload() },
			})
		}),
		SuccessHandler
	)
	await using page = await newPage()
	await goto(page, `/staff/${STAFF_ID}`)

	const staffPage = await StaffPage.new(page)

	// Unchecked: the filter is absent, so both credits arrive.
	await expect(staffPage.progress).toHaveText("2 media")
	await expect(staffPage.credits).toHaveCount(2)
	expect(seen).toEqual([false])

	// An overlay sits above the row, so skip the hit-test and click the input.
	await page.getByRole("checkbox").check({ force: true })

	// The submission re-runs the loader with onList: false, so the server
	// answers with the shorter page and the count follows it.
	await expect(staffPage.credits).toHaveCount(1)
	await expect(staffPage.progress).toHaveText("1 media")
	await expect(page.getByText(BERSERK.title)).toBeVisible()
	await expect(page.getByText(FRIEREN.title)).toBeHidden()
	expect(seen).toEqual([false, true])
})

test("the filter toggles from its label text", async ({
	newPage,
	worker,
	goto,
}) => {
	worker.use(
		anilist.query("routeStaffQuery", () =>
			HttpResponse.json({ data: { Staff: staffPayload() } })
		),
		SuccessHandler
	)
	await using page = await newPage()
	await goto(page, `/staff/${STAFF_ID}`)

	// The filter mounts with the page, so the assertions below see it and
	// not a still-loading shell.
	const filter = page.getByText("Hide media already on my list")
	await expect(filter).toBeVisible()

	// The filter's text and checkbox share a single label: a label nested
	// inside a label is invalid HTML, and browsers disagree on which one
	// owns the click, so the text cannot reliably toggle the checkbox.
	await expect(page.locator("form label label")).toHaveCount(0)

	// Clicking the filter's text toggles the checkbox, like the checkbox
	// itself does.
	await filter.click()
	await expect(page.getByRole("checkbox")).toBeChecked()
})

test("a query failure shows an error state, not a missing staff", async ({
	newPage,
	worker,
	goto,
}) => {
	// A network failure stands in for a Relay error: the query never answers.
	worker.use(anilist.query("routeStaffQuery", () => HttpResponse.error()))

	await using page = await newPage()
	await goto(page, `/staff/${STAFF_ID}`)

	// The failure must not pass itself off as a staff member who does not
	// exist; the error state says something went wrong instead.
	await expect(page.getByText("Something went wrong.")).toBeVisible()
	await expect(page.getByText("Staff member not found")).toHaveCount(0)

	// And it offers a way to retry.
	await expect(page.getByRole("link", { name: "Try again" })).toBeVisible()
})
