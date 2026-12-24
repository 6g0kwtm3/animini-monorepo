import { useWindowVirtualizer as useReactWindowVirtualizer } from "@tanstack/react-virtual"

export function useWindowVirtualizer<TItemElement extends Element>(
	...args: Parameters<typeof useReactWindowVirtualizer<TItemElement>>
) {
	"use no memo"
	// oxlint-disable-next-line react/incompatible-library
	const virtualizer = useReactWindowVirtualizer<TItemElement>(...args)

	return {
		virtualizer,
		virtualItems: virtualizer.getVirtualItems(),
		totalSize: virtualizer.getTotalSize(),
	}
}
