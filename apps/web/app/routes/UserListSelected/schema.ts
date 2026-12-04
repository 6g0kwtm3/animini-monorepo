import { type } from "arktype"

export const Params = type({
	"selected?": "string",
	userName: "string",
	typelist: '"animelist"|"mangalist"',
})

export const SetStatusFormData = type({
	mediaId: "string.integer.parse",
	status: "'COMPLETED'|'CURRENT'|'DROPPED'|'PAUSED'|'PLANNING'|'REPEATING'",
})
