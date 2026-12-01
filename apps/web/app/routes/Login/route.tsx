import { ButtonIcon as ButtonTextIcon } from "@animedes/components/Button"
import { button } from "@animedes/components/button.styles"
import { LayoutBody, LayoutPane } from "@animedes/components/Layout"
import {
	TextFieldOutlined as Outlined,
	TextFieldOutlinedInput,
} from "@animedes/components/TextField"
import { hash32, hex } from "@animedes/hash"
import { setUser } from "@sentry/react-router"
import ReactRelay from "react-relay"
import { redirect, useFetcher } from "react-router"
import { client_get_client } from "../../lib/client"
import { commitLocalUpdate } from "../../lib/Network"
import { route_user_list } from "../../lib/route"
import { TokenToCookie, type Token } from "../../lib/viewer"
import { m } from "../../paraglide/messages"

import type { ReactNode } from "react"
import type { ClientLoaderFunctionArgs, MetaFunction } from "react-router"
import type { routeNavLoginQuery as NavLoginQuery } from "../../gql/routeNavLoginQuery.graphql"
const { graphql } = ReactRelay

export const meta = (() => {
	return [{ title: "Login" }]
}) satisfies MetaFunction

const ANILIST_CLIENT_ID = 3455

export const clientAction = async (args: ClientLoaderFunctionArgs) => {
	const formData = await args.request.formData()
	const { searchParams } = new URL(args.request.url)

	const token = formData.get("token")

	if (typeof token !== "string") {
		return {}
	}

	const client = client_get_client()
	commitLocalUpdate((store) => {
		store.invalidateStore()
	})
	const data = await client.query<NavLoginQuery>(
		graphql`
			query routeNavLoginQuery @raw_response_type @throwOnFieldError {
				Viewer {
					id
					name
				}
			}
		`,
		{},
		{
			networkCacheConfig: {
				metadata: {
					headers: new Headers({ Authorization: `Bearer ${token.trim()}` }),
				},
			},
		}
	)

	if (!data?.Viewer) {
		return {}
	}
	const sessionId = crypto.randomUUID()

	const encoded = TokenToCookie.from({
		token: token,
		viewer: { id: Number(data.Viewer.id), name: data.Viewer.name },
		sessionId,
	} satisfies typeof Token.infer)

	await cookieStore.set({
		name: `anilist-token`,
		value: encoded,
		sameSite: "lax",
		expires: Date.now() + 8 * 7 * 24 * 60 * 60 * 1000, // 8 weeks
		path: "/",
	})
	setUser({ id: sessionId, username: hex(hash32(data.Viewer.name)) })
	return redirect(
		searchParams.get("redirect")
			?? route_user_list({ typelist: "animelist", userName: data.Viewer.name })
	)
}

export default function Login(): ReactNode {
	const fetcher = useFetcher<typeof clientAction>()

	return (
		<LayoutBody>
			<LayoutPane>
				<fetcher.Form method="post" className="grid gap-2">
					<Outlined>
						<TextFieldOutlinedInput
							name="token"
							required
							type="password"
							autoComplete="current-password"
						/>
						<Outlined.Label htmlFor="token">{m.token()}</Outlined.Label>
					</Outlined>

					<footer className="flex justify-end gap-2">
						<a
							target="_blank"
							href={`https://anilist.co/api/v2/oauth/authorize/?${new URLSearchParams(
								{ client_id: String(ANILIST_CLIENT_ID), response_type: "token" }
							)}`}
							rel="noreferrer"
							className={button({})}
						>
							<ButtonTextIcon>
								<img
									loading="lazy"
									src="https://anilist.co/img/icons/icon.svg"
									alt=""
								/>
							</ButtonTextIcon>
							<span>{m.get_token()}</span>
						</a>

						<button type="submit" className={button({ variant: "filled" })}>
							{m.login()}
						</button>
					</footer>
				</fetcher.Form>
			</LayoutPane>
		</LayoutBody>
	)
}
