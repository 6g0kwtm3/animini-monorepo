import { Card } from "@animedes/components/Card"
import {
	LayoutBody,
	LayoutPane,
	Layout as M3Layout,
} from "@animedes/components/Layout"
import { numberToString } from "@animedes/components/numberToString"
import { SnackbarQueue } from "@animedes/components/Snackbar"
// @boundaries-ignore source-exported private packages
import { ClientMiddleware } from "@anitrove/a/prefetch"
// @boundaries-ignore source-exported private packages
import theme from "@anitrove/design/theme"
import * as Ariakit from "@ariakit/react"
import { captureException } from "@sentry/react-router"
import { type ReactNode } from "react"
import {
	isRouteErrorResponse,
	Links,
	Meta,
	Outlet,
	Scripts,
	ScrollRestoration,
	useParams,
	useRouteError,
	type ClientLoaderFunctionArgs,
	type LinksFunction,
	type MiddlewareFunction,
} from "react-router"
import { useIsHydrated } from "~/lib/useIsHydrated"

import environment, {
	loadQueryMiddleware,
	RelayEnvironmentProvider,
} from "./lib/Network"
import { languageToLocale } from "./lib/useLocale"
import tailwind from "./tailwind.css?url"

import type { IEnvironment } from "relay-runtime"

const RelayEnvironment = RelayEnvironmentProvider as (props: {
	children: ReactNode
	environment: IEnvironment
}) => ReactNode

// @boundaries-ignore source-exported private packages
import fonts from "@anitrove/design/fonts"
// @boundaries-ignore source-exported private packages
import { precompileStyles } from "@anitrove/unstyled"

import {
	onAbortNavigationMiddleware,
	useSetupOnAbortNavigation,
} from "./lib/abort-signal-middleware"
import { waitForClientMiddleware } from "./lib/feature-flags"
import { LoadingIndicator } from "./lib/loading-renderer"
import { API_URL } from "./lib/Network/environment"

const fontWeights = [
	...new Set(Object.values(fonts).map((font) => font.fontWeight)),
]

export const links: LinksFunction = () => {
	const apiUrl = new URL(API_URL)
	return [
		{ rel: "preconnect", href: API_URL, crossOrigin: "anonymous" },
		{ rel: "dns-prefetch", href: apiUrl.host + apiUrl.pathname },
		{ rel: "stylesheet", href: tailwind },
		{ rel: "preconnect", href: "https://fonts.googleapis.com" },
		{
			rel: "preconnect",
			href: "https://fonts.gstatic.com",
			crossOrigin: "anonymous",
		},
		{
			rel: "stylesheet",
			href: `https://fonts.googleapis.com/css2?family=Roboto+Flex:opsz,wght@${fontWeights
				.map((fontWeight) => `8..144,${numberToString(fontWeight)}`)
				.join(";")}&display=swap`,
		},
	]
}

export const clientLoader = (args: ClientLoaderFunctionArgs) => {
	return {
		// nonce: Buffer.from(crypto.randomUUID()).toString('base64'),
		language: args.request.headers.get("accept-language"),
	}
}

export function Layout({ children }: { children: ReactNode }): ReactNode {
	// const { theme } = useRawLoaderData<typeof loader>()
	// const { locale, dir } = useLocale()
	// const { nonce } = useRawLoaderData()
	// setLanguageTag(locale)

	const isHydrated = useIsHydrated()
	const params = useParams()
	const { lang, dir } =
		languageToLocale(params.locale ?? null)
		?? ({ lang: "en", dir: "ltr" } as const)

	useSetupOnAbortNavigation()

	return (
		<html
			lang={lang}
			dir={dir}
			style={theme}
			data-testid={isHydrated ? "hydrated" : null}
			className="bg-surface text-on-surface contrast-standard theme-light contrast-more:contrast-high dark:theme-dark font-['Roboto_Flex','Noto_Sans',sans-serif] [color-scheme:light_dark] [font-optical-sizing:auto]"
		>
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				{/* <meta
					httpEquiv="Content-Security-Policy"
					content={`script-src 'strict-dynamic' 'nonce-${nonce}' 'unsafe-inline' http: https:;
 object-src 'none';
 base-uri 'none';
 require-trusted-types-for 'script';
 report-uri https://csp.example.com;`}
				/> */}
				<Meta />
				<Links />
			</head>
			<body>
				<ClientMiddleware value={clientMiddleware as MiddlewareFunction[]}>
					<RelayEnvironment environment={environment}>
						<SnackbarQueue>
							<Ariakit.HeadingLevel>{children}</Ariakit.HeadingLevel>
						</SnackbarQueue>
					</RelayEnvironment>
				</ClientMiddleware>
				<ScrollRestoration
				//  nonce={nonce}
				/>
				<Scripts
				// nonce={nonce}
				/>
			</body>
		</html>
	)
}

export const clientMiddleware = [
	onAbortNavigationMiddleware,
	waitForClientMiddleware,
	loadQueryMiddleware,
]

export default function App(): ReactNode {
	return <Outlet />
}

export function HydrateFallback() {
	return (
		<M3Layout>
			<LayoutBody>
				<LayoutPane
					style={precompileStyles({
						justifyContent: "center",
						alignItems: "center",
						display: "flex",
						height: "100svh",
					})}
				>
					<LoadingIndicator></LoadingIndicator>
				</LayoutPane>
			</LayoutBody>
		</M3Layout>
	)
}

export function ErrorBoundary(): ReactNode {
	const error = useRouteError()

	// when true, this is what used to go to `CatchBoundary`
	if (isRouteErrorResponse(error)) {
		return (
			<div>
				<Ariakit.Heading>Oops</Ariakit.Heading>
				<p>Status: {error.status}</p>
				<p>{error.data}</p>
			</div>
		)
	}
	void captureException(error)
	// Don't forget to typecheck with your own logic.
	// Any value can be thrown, not just errors!
	let errorMessage = "Unknown error"
	if (Error.isError(error)) {
		errorMessage = error.message || errorMessage
	}

	return (
		<Card
			variant="elevated"
			className="bg-error-container text-on-error-container m-4"
		>
			<Ariakit.Heading className="text-headline-md text-balance">
				Uh oh ...
			</Ariakit.Heading>
			<p className="text-headline-sm">Something went wrong.</p>
			<pre className="text-body-md overflow-auto">{errorMessage}</pre>
		</Card>
	)
}
