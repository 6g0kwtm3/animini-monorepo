import {
	OperationTypeNode,
	type FragmentSpreadNode,
	type OperationDefinitionNode,
} from "graphql"

import type {
	GraphQLESLintRule,
	GraphQLESTreeNode,
} from "@graphql-eslint/eslint-plugin"

export const rule: GraphQLESLintRule = {
	meta: {
		type: "suggestion",
		schema: [],
		fixable: "code",
		messages: {
			"require-alias-on-fragment-spread": `Fragment spread \`...{{ fragment }}\` is missing the \`@alias\` directive.`,
		},
	},
	create(context) {
		const spreadsWithoutAlias: GraphQLESTreeNode<FragmentSpreadNode>[] = []

		// An `@inline` fragment is a shape declared onto its parent node: the spread
		// creates no percolation key, so there is nothing to alias. Collected here
		// because the fragment definition is visited after the spread that uses it.
		const inlineFragmentNames = new Set<string>()

		let ancestorNode: GraphQLESTreeNode<OperationDefinitionNode> | null = null
		return {
			OperationDefinition(node) {
				ancestorNode = node
			},
			"OperationDefinition:exit"() {
				ancestorNode = null
			},
			FragmentDefinition(node) {
				if ((node.directives ?? []).some((d) => d.name.value === "inline")) {
					inlineFragmentNames.add(node.name.value)
				}
			},
			FragmentSpread(node) {
				if (
					ancestorNode != null
					&& (ancestorNode.operation === OperationTypeNode.MUTATION
						|| ancestorNode.operation === OperationTypeNode.SUBSCRIPTION)
				) {
					return
				}

				const hasAlias = (node.directives ?? []).some(
					(d) => d.name.value === "alias"
				)

				if (hasAlias) {
					return
				}

				if (
					node.name.value.endsWith("_assignable")
					|| node.name.value.endsWith("_plural")
				) {
					return
				}

				spreadsWithoutAlias.push(node)
			},
			"Program:exit"() {
				for (const fragment of spreadsWithoutAlias) {
					if (inlineFragmentNames.has(fragment.name.value)) {
						continue
					}
					context.report({
						node: fragment,
						messageId: "require-alias-on-fragment-spread",
						data: { fragment: fragment.name.value },
						fix(fixer) {
							return fixer.insertTextAfter(fragment, " @alias")
						},
					})
				}
			},
		}
	},
}
