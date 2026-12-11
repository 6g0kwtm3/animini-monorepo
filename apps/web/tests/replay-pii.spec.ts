import { expect } from "@playwright/test"

import { CANARY_ID, CANARY_NAME, test } from "./fixtures"

const Viewer = { id: CANARY_ID, name: CANARY_NAME }

const SENTRY_ENVELOPE = "**/*.sentry.io/api/**"

test("replay payloads keep the profile URL scrubbed", async ({
	context,
	login,
	newPage,
	goto,
}) => {
	const replayEnvelopes: string[] = []

	await context.route(SENTRY_ENVELOPE, async (route) => {
		const body = route.request().postDataBuffer()?.toString("utf8") ?? ""
		// Only a replay whose metadata covers the profile visit can prove the URL
		// was scrubbed; the homepage segment `newPage()` starts on cannot.
		if (body.includes(`"type":"replay_event"`) && body.includes(`/user/`)) {
			void replayEnvelopes.push(body)
		}
		await route.fallback()
	})

	await login(Viewer)
	await using page = await newPage()
	await goto(page, `/user/${CANARY_NAME}`)
	await page.waitForTimeout(2000)

	// An error samples the buffered replay and flushes it right away: waiting
	// for the 5s flush interval instead would race the test teardown.
	await page.evaluate(() => {
		void setTimeout(() => {
			throw new Error("replay-pii")
		}, 0)
	})

	await expect
		.poll(() => replayEnvelopes.length, { timeout: 20000 })
		.toBeGreaterThan(0)
	expect(replayEnvelopes.join("\n")).not.toContain(CANARY_NAME)
})
