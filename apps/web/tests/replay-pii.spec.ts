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
		// The error below flushes the buffered replay; a session-sampled segment
		// from the homepage would not cover the profile visit this test asserts on.
		if (
			body.includes(`"type":"replay_event"`)
			&& body.includes(`"replay_type":"buffer"`)
		) {
			void replayEnvelopes.push(body)
		}
		await route.fallback()
	})

	await login(Viewer)
	await using page = await newPage()
	await goto(page, `/user/${CANARY_NAME}`)
	await page.waitForTimeout(2000)

	// An error samples the buffered replay, which flushes it right away: waiting
	// for the 5s flush interval instead would race the test teardown.
	await page.evaluate(() => {
		void setTimeout(() => {
			throw new Error("replay-pii")
		}, 0)
	})

	await expect
		.poll(() => replayEnvelopes.length, { timeout: 20000 })
		.toBeGreaterThan(0)

	const replay = replayEnvelopes.join("\n")
	expect(replay).toContain(`/user/`)
	expect(replay).not.toContain(CANARY_NAME)
})
