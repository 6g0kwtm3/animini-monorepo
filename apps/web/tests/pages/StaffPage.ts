import { expect } from "@playwright/test"

import { Nav } from "./Nav"

import type { Locator, Page } from "@playwright/test"

export class StaffPage {
	addToPlanned: Locator
	credits: Locator
	loadMore: Locator
	loginToEdit: Locator
	nav: Nav
	plannedBadge: Locator
	progress: Locator
	private constructor(page: Page) {
		this.nav = new Nav(page)
		const main = page.getByRole("main")
		this.credits = main.getByTestId("media-list-item")
		this.progress = main.getByTestId("staff-progress")
		this.plannedBadge = main.getByTestId("staff-planned-badge")
		this.addToPlanned = main.getByRole("button", { name: "Add to planned" })
		this.loadMore = main.getByRole("button", { name: "Load more" })
		this.loginToEdit = main.getByRole("link", {
			name: "Login to edit",
			exact: true,
		})
	}
	static async new(page: Page): Promise<StaffPage> {
		await expect(page).toHaveTitle(/Staff - /)
		await expect(page.getByTestId("staff-progress")).toBeVisible()
		return new StaffPage(page)
	}
}
