import { Button } from "@animedes/components/Button"
import {
	List,
	ListItem,
	ListItemAvatar,
	ListItemContent,
	ListItemContentSubtitle as ListItemSubtitle,
	ListItemContentTitle as ListItemTitle,
} from "@animedes/components/List"
import {
	TooltipDisclosure,
	TooltipRich,
	TooltipRichActions,
	TooltipRichContainer,
	TooltipRichTrigger,
} from "@animedes/components/Tooltip"
// @boundaries-ignore source-exported private packages
import { A } from "@anitrove/a"
// @boundaries-ignore source-exported private packages
import { state } from "@anitrove/design"
// @boundaries-ignore source-exported private packages
import { precompileStyles } from "@anitrove/unstyled"
import { ErrorBoundary } from "@sentry/react-router"
import { Suspense } from "react"
// console.log(R)
import ReactRelay, { useLazyLoadQuery } from "react-relay"
import { useFetcher } from "react-router"
import { m } from "~/lib/paraglide"
import { route_user } from "~/lib/route"

import type { clientAction as userFollowAction } from "../UserFollow/route"
import type { ReactNode } from "react"
import type { UserLinkCardQuery } from "~/gql/UserLinkCardQuery.graphql"
const { graphql } = ReactRelay

export function UserLink(props: { children: ReactNode; userName: string }) {
	return (
		<TooltipRich placement="top">
			<TooltipRichTrigger
				render={<A href={route_user({ userName: props.userName })}></A>}
			>
				{props.children}
			</TooltipRichTrigger>
			<TooltipDisclosure>
				{m.more_about_user({ userName: props.userName })}
			</TooltipDisclosure>

			<ErrorBoundary>
				<Suspense>
					<TooltipRichContainer className="text-start" unmountOnHide>
						<UserCard userName={props.userName}></UserCard>
					</TooltipRichContainer>
				</Suspense>
			</ErrorBoundary>
		</TooltipRich>
	)
}

function UserCard(props: { userName: string }) {
	const data = useLazyLoadQuery<UserLinkCardQuery>(
		graphql`
			query UserLinkCardQuery($userName: String!)
			@raw_response_type
			@throwOnFieldError {
				Viewer: userFromToken
				User(name: $userName) {
					id
					avatar {
						medium
						large
					}
					isFollower
					isFollowing
				}
			}
		`,
		{ userName: props.userName }
	)

	const follow = useFetcher<typeof userFollowAction>({
		key: `${props.userName}-follow`,
	})

	return (
		data.User && (
			<>
				<div className="-mx-4 -my-2">
					<List>
						<ListItem first last style={precompileStyles({ ...state("none") })}>
							<ListItemAvatar>
								{data.User.avatar?.large ? (
									<img
										src={data.User.avatar.large}
										className="bg-(image:--bg) bg-cover bg-center object-cover object-center"
										style={{ "--bg": `url(${data.User.avatar.medium ?? ""})` }}
										loading="lazy"
										alt=""
									/>
								) : null}
							</ListItemAvatar>
							<ListItemContent>
								<ListItemTitle>{props.userName}</ListItemTitle>
								<ListItemSubtitle>
									{data.User.isFollower ? "Follower" : "Not follower"}
								</ListItemSubtitle>
							</ListItemContent>
						</ListItem>
					</List>
				</div>

				<TooltipRichActions>
					{data.Viewer?.name && data.Viewer.name !== props.userName ? (
						<follow.Form method="post" action={`/follow/${data.User.id}`}>
							<input
								type="hidden"
								name="isFollowing"
								value={
									(follow.formData?.get("isFollowing")
									?? follow.data?.ToggleFollow.isFollowing
									?? data.User.isFollowing)
										? ""
										: "true"
								}
								id=""
							/>

							<Button type="submit" aria-disabled={!data.User.id}>
								{(follow.formData?.get("isFollowing")
								?? follow.data?.ToggleFollow.isFollowing
								?? data.User.isFollowing)
									? m.unfollow_button()
									: m.follow_button()}
							</Button>
						</follow.Form>
					) : null}
				</TooltipRichActions>
				{/* <TooltipRichSubhead>{props.children}</TooltipRichSubhead>
			<TooltipRichSupportingText>{props.children}</TooltipRichSupportingText> */}
			</>
		)
	)
}
