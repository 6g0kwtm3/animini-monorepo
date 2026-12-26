import {
	AST_NODE_TYPES,
	type TSESTree,
} from "@typescript-eslint/typescript-estree"
import {
	Scope,
	type RuleContext,
	type RuleModule,
} from "@typescript-eslint/utils/ts-eslint"

const STABLE_SOURCE = "@animedes/react-stable"
const STABLE_NAME = "stable"

export const rule: RuleModule<"top-level-binding-required"> = {
	meta: {
		type: "problem",
		docs: {
			description:
				"Require stable() arguments to be imported or declared at the module's top level",
		},
		schema: [],
		messages: {
			"top-level-binding-required":
				"stable() takes only top-level bindings: '{{name}}' must be imported or declared at module scope. If the value comes from a library hook you don't control, pnpm patch the library; if the code is yours, hoist it or wrap the value in useMemo/useEffect.",
		},
		defaultOptions: [],
	},
	create(context: RuleContext<"top-level-binding-required", []>) {
		const { sourceCode } = context

		/**
		 * The scope holding the file's top-level declarations: the module scope
		 * for ESM files, the global scope for scripts - the innermost scope whose
		 * block is the Program node.
		 */
		function getTopScope(from: TSESTree.Node): Scope.Scope {
			const program: TSESTree.Program = sourceCode.ast
			let scope: Scope.Scope = sourceCode.getScope(from)
			for (;;) {
				if (scope.block === program) {
					return scope
				}
				const upper: null | Scope.Scope = scope.upper
				if (upper == null) {
					return scope
				}
				scope = upper
			}
		}

		/**
		 * True when the call sits directly in the module's top-level scope. An
		 * argument there is evaluated once when the module loads, so the value it
		 * produces keeps a single identity and branding it as stable is accurate -
		 * only a call nested in a function can receive a value that is recreated,
		 * so those are the only ones worth reporting.
		 */
		function isCallAtTopLevel(node: TSESTree.CallExpression): boolean {
			return sourceCode.getScope(node).block === sourceCode.ast
		}

		/**
		 * The binding an identifier resolves to, innermost first, so a local
		 * shadowing a top-level name wins and shadowing is caught.
		 */
		function resolveBinding(node: TSESTree.Identifier): null | Scope.Variable {
			let scope: null | Scope.Scope = sourceCode.getScope(node)
			while (scope != null) {
				const reference: Scope.Reference | undefined = scope.references.find(
					(candidate) => candidate.identifier === node
				)
				if (reference !== undefined) {
					return reference.resolved
				}
				scope = scope.upper
			}
			return null
		}

		/** True when the binding is defined in the module's top-level scope. */
		function isTopLevel(
			binding: Scope.Variable,
			topScope: Scope.Scope
		): boolean {
			return binding.scope === topScope
		}

		/** True when the callee resolves to a `stable` import of this package. */
		function isStableImport(identifier: TSESTree.Identifier): boolean {
			const binding = resolveBinding(identifier)
			if (binding == null) {
				return false
			}
			return binding.defs.some(isStableImportDefinition)
		}

		function isStableImportDefinition(definition: Scope.Definition): boolean {
			if (definition.type !== Scope.DefinitionType.ImportBinding) {
				return false
			}
			const { node, parent } = definition
			if (node.type !== AST_NODE_TYPES.ImportSpecifier) {
				return false
			}
			if (parent.type !== AST_NODE_TYPES.ImportDeclaration) {
				return false
			}
			const { imported } = node
			const importedName =
				imported.type === AST_NODE_TYPES.Identifier
					? imported.name
					: imported.value
			if (importedName !== STABLE_NAME) {
				return false
			}
			return parent.source.value === STABLE_SOURCE
		}

		function isAcceptedArgument(
			argument: TSESTree.Node,
			topScope: Scope.Scope
		): boolean {
			if (argument.type === AST_NODE_TYPES.Identifier) {
				const binding = resolveBinding(argument)
				return binding != null && isTopLevel(binding, topScope)
			}
			if (argument.type === AST_NODE_TYPES.MemberExpression) {
				return isMemberOnTopLevel(argument, topScope)
			}
			return false
		}

		/** A property read inherits the lifetime of its base object's binding. */
		function isMemberOnTopLevel(
			node: TSESTree.MemberExpression,
			topScope: Scope.Scope
		): boolean {
			let base: TSESTree.Node = node
			while (base.type === AST_NODE_TYPES.MemberExpression) {
				base = base.object
			}
			if (base.type !== AST_NODE_TYPES.Identifier) {
				return false
			}
			const binding = resolveBinding(base)
			return binding != null && isTopLevel(binding, topScope)
		}

		function describeArgument(argument: TSESTree.Node): string {
			if (argument.type === AST_NODE_TYPES.Identifier) {
				return argument.name
			}
			return sourceCode.getText(argument)
		}

		return {
			CallExpression(node: TSESTree.CallExpression) {
				const { callee } = node
				if (callee.type !== AST_NODE_TYPES.Identifier) {
					return
				}
				if (!isStableImport(callee)) {
					return
				}
				if (isCallAtTopLevel(node)) {
					return
				}
				const topScope = getTopScope(node)
				for (const argument of node.arguments) {
					if (!isAcceptedArgument(argument, topScope)) {
						context.report({
							node: argument,
							messageId: "top-level-binding-required",
							data: { name: describeArgument(argument) },
						})
					}
				}
			},
		}
	},
}
