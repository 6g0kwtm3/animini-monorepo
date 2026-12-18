import {
	getClient,
	init,
	type Event,
	type ReplayFrameEvent,
} from "@sentry/react-router"
import { expect, it } from "vitest"

import {
	beforeAddRecordingEvent,
	installReplayScrubber,
	scrubReplayEvent,
	scrubUrls,
	telemetryScrub,
} from "./sentry-scrub"

const CANARY = "e2e-pii-canary-name"

/**
 * Captured from a real replay envelope, sent while the page was on
 * `/user/e2e-pii-canary-name/mangalist`. Only the fields that carried the URL
 * are kept.
 */
const replayEvent: Event & { urls: string[] } = {
	type: "replay_event",
	event_id: "95bbdafc218a49c786a6deeb13b54324",
	urls: [`http://localhost:3000/user/${CANARY}/mangalist`],
	request: {
		url: `http://localhost:3000/user/${CANARY}/mangalist`,
		headers: { "User-Agent": "Mozilla/5.0" },
	},
	transaction: `/user/${CANARY}/mangalist`,
}

const navigationSpanFrame = {
	type: 5,
	timestamp: 1796859337.829,
	data: {
		tag: "performanceSpan",
		payload: {
			op: "navigation.navigate",
			description: `http://localhost:3000/user/${CANARY}/mangalist`,
			startTimestamp: 1796859337.829,
			endTimestamp: 1796859338.009,
			data: { size: 9802, decodedBodySize: 25865 },
		},
	},
} satisfies ReplayFrameEvent

const historyBreadcrumbFrame = {
	type: 5,
	timestamp: 1796859338.039,
	data: {
		tag: "breadcrumb",
		payload: {
			timestamp: 1796859338.039,
			type: "default",
			category: "navigation",
			data: {
				from: `http://localhost:3000/user/${CANARY}`,
				to: `http://localhost:3000/user/${CANARY}/mangalist`,
			},
		},
	},
} satisfies ReplayFrameEvent

const optionsFrame = {
	type: 5,
	timestamp: 1796859338.039,
	data: {
		tag: "options",
		payload: {
			blockAllMedia: true,
			errorSampleRate: 1,
			maskAllInputs: true,
			maskAllText: true,
			networkCaptureBodies: true,
			networkDetailHasUrls: false,
			networkRequestHasHeaders: true,
			networkResponseHasHeaders: true,
			sessionSampleRate: 0.1,
			shouldRecordCanvas: false,
			useCompression: false,
			useCompressionOption: true,
		},
	},
} satisfies ReplayFrameEvent

/** The same wiring `entry.client.tsx` performs, against a client that never sends. */
function scrubClient() {
	init({
		...telemetryScrub,
		dsn: "https://b72170d9bac5ee68ab3ce649b3aad356@o4508677510201344.ingest.de.sentry.io/4508677512888400",
		defaultIntegrations: false,
		integrations: [],
		tracesSampleRate: 0,
	})

	const client = getClient()
	if (client == null) {
		throw new Error("Sentry client was not initialized")
	}

	installReplayScrubber(client)

	return client
}

/** `@sentry/replay` prepares the replay event with `prepareEvent`, which runs the client's processors. */
async function prepare(
	client: ReturnType<typeof scrubClient>,
	event: Event
): Promise<Event> {
	let prepared = event
	for (const processor of client.getEventProcessors()) {
		prepared = (await processor(prepared, {})) ?? prepared
	}

	return prepared
}

it("scrubs the URLs a replay event reports", async () => {
	const prepared = await prepare(scrubClient(), structuredClone(replayEvent))

	expect(JSON.stringify(prepared)).not.toContain(CANARY)

	const urls = "urls" in prepared ? prepared.urls : undefined
	expect(urls).toEqual([`http://localhost:3000${prepared.transaction}`])
	expect(prepared.transaction).toMatch(/^\/user\/[0-9a-f]+\/mangalist$/)
	expect(prepared.request?.url).toBe(
		`http://localhost:3000${prepared.transaction}`
	)
})

it("scrubs the URL fields of the frames Replay records", () => {
	const span = beforeAddRecordingEvent(structuredClone(navigationSpanFrame))
	expect(JSON.stringify(span)).not.toContain(CANARY)
	expect(
		span.data.tag === "performanceSpan"
			? span.data.payload.description
			: undefined
	).toMatch(/^http:\/\/localhost:3000\/user\/[0-9a-f]+\/mangalist$/)

	const breadcrumb = beforeAddRecordingEvent(
		structuredClone(historyBreadcrumbFrame)
	)
	expect(JSON.stringify(breadcrumb)).not.toContain(CANARY)
})

it("scrubs URLs wherever the SDK nests them", () => {
	const event = {
		exception: {
			values: [
				{
					mechanism: {
						handled: false,
						type: "react_router.client_loader",
						data: { "url.full": `/user/${CANARY}` },
					},
				},
			],
		},
	}

	scrubUrls(event)

	expect(JSON.stringify(event)).not.toContain(CANARY)
	const scrubbed = event.exception.values[0]?.mechanism.data["url.full"]
	expect(scrubbed).toMatch(new RegExp(["^/user/", "[0-9a-f]+$"].join("")))
})

it("leaves frames and events without a page URL alone", () => {
	expect(beforeAddRecordingEvent(structuredClone(optionsFrame))).toEqual(
		optionsFrame
	)
	expect(scrubReplayEvent({ message: "boom" })).toEqual({ message: "boom" })
})
