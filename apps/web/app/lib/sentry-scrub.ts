import { scrubPathname, scrubUrl } from "./scrub"

import type {
	BrowserOptions,
	Event,
	ReplayFrameEvent,
} from "@sentry/react-router"

/** Fields the SDK copies onto every event from the current page. */
interface EventUrls {
	transaction?: string
	request?: { url?: string }
}

/** The SDK only models `urls` on replay events in its own envelope code, not on `Event`. */
interface ReplayEventUrls extends EventUrls {
	urls?: readonly string[]
}

/** Breadcrumbs, replay breadcrumb frames and replay span frames keep URLs in these fields. */
interface FrameUrls {
	description?: string
	data?: object
}

interface EventProcessorHost {
	addEventProcessor(processor: (event: Event) => Event): void
}

function scrubFrameUrls(frame: FrameUrls): void {
	if (frame.description != null) {
		frame.description = scrubUrl(frame.description)
	}

	scrubDataUrls(frame.data)
}

function scrubDataUrls(data: object | undefined): void {
	if (data == null) {
		return
	}
	if ("from" in data && typeof data.from === "string") {
		data.from = scrubUrl(data.from)
	}
	if ("to" in data && typeof data.to === "string") {
		data.to = scrubUrl(data.to)
	}
	if ("url" in data && typeof data.url === "string") {
		data.url = scrubUrl(data.url)
	}
}

function scrubEventUrls(event: EventUrls): void {
	if (event.transaction != null) {
		event.transaction = scrubPathname(event.transaction)
	}
	if (event.request?.url != null) {
		event.request.url = scrubUrl(event.request.url)
	}
}

/** Scrubs the URLs a replay event reports for the segment it covers. */
export function scrubReplayEvent(event: Event): Event {
	if (event.type === "replay_event") {
		scrubEventUrls(event)
		scrubReplayUrls(event)
	}

	return event
}

function scrubReplayUrls(event: ReplayEventUrls): void {
	if (event.urls == null) {
		return
	}

	event.urls = event.urls.map((url) => scrubUrl(url))
}

/**
 * Replay events never reach `beforeSend`: `@sentry/replay` prepares them with
 * `prepareEvent`, which only runs event processors. Registering there is the
 * only way to scrub what the replay event itself reports.
 */
export function installReplayScrubber(
	client: EventProcessorHost | undefined
): void {
	client?.addEventProcessor(scrubReplayEvent)
}

/** Scrubs the frames Replay records itself (breadcrumbs, performance spans). */
export function beforeAddRecordingEvent(
	event: ReplayFrameEvent
): ReplayFrameEvent {
	if (event.data.tag === "breadcrumb" || event.data.tag === "performanceSpan") {
		scrubFrameUrls(event.data.payload)
	}

	return event
}

export const telemetryScrub: Pick<
	BrowserOptions,
	"beforeBreadcrumb" | "beforeSend" | "beforeSendSpan"
> = {
	beforeBreadcrumb(breadcrumb) {
		scrubFrameUrls(breadcrumb)
		return breadcrumb
	},
	beforeSend(event) {
		scrubEventUrls(event)
		return event
	},
	beforeSendSpan(span) {
		const path = span.attributes["url.path"]
		if (typeof path === "string") {
			span.attributes["url.path"] = scrubPathname(path)
		}

		const full = span.attributes["url.full"]
		if (typeof full === "string") {
			span.attributes["url.full"] = scrubUrl(full)
		}

		return span
	},
}
