import * as Ariakit from "@ariakit/react"
import { use, useId, type ReactNode } from "react"
import MaterialSymbolsCheckBox from "~icons/material-symbols/check-box"
import MaterialSymbolsCheckBoxOutlineBlank from "~icons/material-symbols/check-box-outline-blank"
import MaterialSymbolsCircleOutline from "~icons/material-symbols/circle-outline"
import MaterialSymbolsIndeterminateCheckBox from "~icons/material-symbols/indeterminate-check-box"
import MaterialSymbolsRadioButtonCheckedOutline from "~icons/material-symbols/radio-button-checked-outline"

import { LabelId } from "./LabelId"
import { TouchTarget } from "./Tooltip"

export function Checkbox({
	children,
	...props
}: Omit<Ariakit.CheckboxProps, "id"> & { children?: ReactNode }): ReactNode {
	const newId = useId()
	const id = use(LabelId) ?? newId
	return (
		<label className="group relative flex items-center gap-2" htmlFor={id}>
			<Ariakit.VisuallyHidden>
				<Ariakit.Checkbox {...props} id={id} />
			</Ariakit.VisuallyHidden>
			<div className="text-primary i hidden group-has-checked:block">
				<MaterialSymbolsCheckBox />
			</div>
			<div className="i hidden group-has-[input:not(:checked)]:block">
				<MaterialSymbolsCheckBoxOutlineBlank />
			</div>
			<div className="i hidden group-has-indeterminate:block">
				<MaterialSymbolsIndeterminateCheckBox />
			</div>
			<TouchTarget />
			{children}
		</label>
	)
}
export function Radio({
	children,
	...props
}: Omit<Ariakit.RadioProps, "id"> & { children?: ReactNode }): ReactNode {
	const newId = useId()
	const id = use(LabelId) ?? newId
	return (
		<label className="group relative flex items-center gap-2" htmlFor={id}>
			<Ariakit.VisuallyHidden>
				<Ariakit.Radio {...props} id={id} />
			</Ariakit.VisuallyHidden>
			<div className="text-primary i hidden group-has-checked:block">
				<MaterialSymbolsRadioButtonCheckedOutline />
			</div>
			<div className="i hidden group-has-[input:not(:checked)]:block">
				<MaterialSymbolsCircleOutline />
			</div>

			<TouchTarget />
			{children}
		</label>
	)
}
