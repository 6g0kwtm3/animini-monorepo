import { expect } from "@playwright/test"

import { Nav } from "./Nav"

import type { Locator, Page } from "@playwright/test"

export class StaffPage {
	credits: Locator
	loadMore: Locator
	nav: Nav
	progress: Locator
	private constructor(page: Page) {
		this.nav = new Nav(page)
		const main = page.getByRole("main")
		this.credits = main.getByTestId("media-list-item")
		this.progress = main.getByTestId("staff-progress")
		this.loadMore = main.getByRole("button", { name: /Load more/ })
	}
	static async new(page: Page): Promise<StaffPage> {
		await expect(page).toHaveTitle(/Staff - /)
		await expect(page.getByTestId("staff-progress")).toBeVisible()
		return new StaffPage(page)
	}
}
