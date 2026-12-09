import { setup } from "@ark/attest"
import { ModuleResolutionKind } from "typescript"

export default () =>
	setup({
		compilerOptions: {
			// oxlint-disable-next-line typescript/consistent-type-assertions
			moduleResolution: "Bundler" as unknown as ModuleResolutionKind.Bundler,
		},
	})
