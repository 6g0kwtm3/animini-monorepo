import { scrubUrl } from "./scrub"

import type {
	BrowserOptions,
	Event,
	ReplayFrameEvent,
} from "@sentry/react-router"

const MAX_DEPTH = 8

interface EventProcessorHost {
	addEventProcessor(processor: (event: Event) => Event): void
}

/**
 * Rewrites every page URL a payload carries, wherever the SDK put it: `urls`
 * on a replay event, `request.url` and `transaction` on an error event,
 * `url.full` inside a capture mechanism, span attributes, breadcrumb data.
 */
export function scrubUrls(value: unknown, depth = 0): void {
	if (depth >= MAX_DEPTH || value == null || typeof value !== "object") {
		return
	}

	const entries: [number | string, unknown][] = Array.isArray(value)
		? value.map((child: unknown, index: number) => [index, child])
		: Object.entries(value)

	for (const [key, child] of entries) {
		if (typeof child === "string") {
			if (child.includes("/")) {
				void Object.assign(value, { [key]: scrubUrl(child) })
			}
			continue
		}

		scrubUrls(child, depth + 1)
	}
}

/** Scrubs the URLs a replay event reports for the segment it covers. */
export function scrubReplayEvent(event: Event): Event {
	scrubUrls(event)
	return event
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
		scrubUrls(event.data.payload)
	}

	return event
}

export const telemetryScrub: Pick<
	BrowserOptions,
	"beforeBreadcrumb" | "beforeSend" | "beforeSendSpan"
> = {
	beforeBreadcrumb(breadcrumb) {
		scrubUrls(breadcrumb)
		return breadcrumb
	},
	beforeSend(event) {
		scrubUrls(event)
		return event
	},
	beforeSendSpan(span) {
		scrubUrls(span)
		return span
	},
}
