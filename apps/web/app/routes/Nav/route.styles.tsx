import * as layoutStyles from "@animedes/components/Layout.styles"
import * as design from "@animedes/design"
import { create } from "@animedes/unstyled"

export const styles = create({
	layout: {
		[layoutStyles.Navigation.name]: { base: "bar", [design.media.sm]: "rail" },
	},
})
