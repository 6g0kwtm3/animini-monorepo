import * as Ariakit from "@ariakit/react"
import { use, useId, type ReactNode } from "react"
import MaterialSymbolsCheckBox from "~icons/material-symbols/check-box"
import MaterialSymbolsCheckBoxOutlineBlank from "~icons/material-symbols/check-box-outline-blank"
import MaterialSymbolsCircleOutline from "~icons/material-symbols/circle-outline"
import MaterialSymbolsIndeterminateCheckBox from "~icons/material-symbols/indeterminate-check-box"
import MaterialSymbolsRadioButtonCheckedOutline from "~icons/material-symbols/radio-button-checked-outline"

import { LabelId } from "./LabelId"
import { TouchTarget } from "./Tooltip"

export function Checkbox(props: Omit<Ariakit.CheckboxProps, "id">): ReactNode {
	const newId = useId()
	const labelId = use(LabelId)
	const id = labelId ?? newId
	const content = (
		<>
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
		</>
	)
	// A Label already wraps the control in its own <label> and associates it
	// with this id. A second, nested <label> is invalid HTML, and browsers
	// disagree on which one owns the click, so the wrapper is only a label
	// when the control stands on its own.
	return labelId == null ? (
		<label className="group relative" htmlFor={id}>
			{content}
		</label>
	) : (
		<div className="group relative">{content}</div>
	)
}
export function Radio(props: Omit<Ariakit.RadioProps, "id">): ReactNode {
	const newId = useId()
	const labelId = use(LabelId)
	const id = labelId ?? newId
	const content = (
		<>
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
		</>
	)
	// A Label already wraps the control in its own <label> and associates it
	// with this id. A second, nested <label> is invalid HTML, and browsers
	// disagree on which one owns the click, so the wrapper is only a label
	// when the control stands on its own.
	return labelId == null ? (
		<label className="group relative" htmlFor={id}>
			{content}
		</label>
	) : (
		<div className="group relative">{content}</div>
	)
}
