import { expect, type Locator, type Page } from "@playwright/test"

import { Nav } from "./Nav"

export class TypelistPage {
	nav: Nav
	page: Page
	public readonly search: Locator
	private constructor(page: Page) {
		this.nav = new Nav(page)
		this.page = page
		this.search = page.getByRole("searchbox", { name: "Search list" })
	}
	static async new(page: Page): Promise<TypelistPage> {
		await expect(page).toHaveTitle(/(anime|manga) list/)
		return new TypelistPage(page)
	}

	public entry(mediaTitle: RegExp | string) {
		return new MediaListItem(
			this.page
				.getByTestId("media-list-item")
				.filter({ has: this.page.getByText(mediaTitle) })
		)
	}
}

class MediaListItem {
	public readonly addToList: Locator
	public readonly privateBadge: Locator
	public readonly progress: Locator
	public readonly status: Locator
	public readonly sync: Locator
	constructor(locator: Locator) {
		this.sync = locator.getByRole("button", { name: "Sync" })
		this.addToList = locator.getByRole("button", { name: "Add to list" })
		this.progress = locator.getByTestId("progress")
		this.privateBadge = locator.getByTestId("private-badge")
		this.status = locator.getByTestId("media-status")
	}
}
