import { hash32, hex } from "@animedes/hash"
import { matchPath, generatePath } from "react-router"

/** Scrubs the pathname of a full URL; anything that is not a URL is treated as a pathname. */
export function scrubUrl(url: string): string {
	if (!URL.canParse(url)) {
		return scrubPathname(url)
	}

	const parsed = new URL(url)
	parsed.pathname = scrubPathname(parsed.pathname)
	return parsed.toString()
}

export function scrubPathname(pathname: string): string {
	const matchTypelist = matchPath(
		{ path: `/:locale?/user/:userName/:typelist/:selected?`, end: false },
		pathname
	)

	if (matchTypelist != null) {
		return generatePath(matchTypelist.pattern.path, {
			...matchTypelist.params,
			userName:
				matchTypelist.params.userName !== undefined
					? hex(hash32(matchTypelist.params.userName))
					: undefined,
			selected:
				matchTypelist.params.selected !== undefined
					? hex(hash32(matchTypelist.params.selected))
					: undefined,
		})
	}

	const matchUserName = matchPath(
		{ path: `/:locale?/user/:userName`, end: false },
		pathname
	)

	if (matchUserName != null) {
		return generatePath(matchUserName.pattern.path, {
			...matchUserName.params,
			userName:
				matchUserName.params.userName !== undefined
					? hex(hash32(matchUserName.params.userName))
					: undefined,
		})
	}

	return pathname
}
