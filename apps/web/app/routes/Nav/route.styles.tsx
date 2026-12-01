import * as layoutStyles from "@animedes/components/Layout.styles"
// @boundaries-ignore source-exported private packages
import * as design from "@anitrove/design"
// @boundaries-ignore source-exported private packages
import { create } from "@anitrove/unstyled"

export const styles = create({
	layout: {
		[layoutStyles.Navigation.name]: { base: "bar", [design.media.sm]: "rail" },
	},
})
