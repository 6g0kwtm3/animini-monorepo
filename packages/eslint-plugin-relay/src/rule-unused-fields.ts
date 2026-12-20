/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the LICENSE file
 * in the root directory of https://github.com/relayjs/eslint-plugin-relay.
 */

import { Kind, OperationTypeNode, visit, type DocumentNode } from "graphql"

import {
	getGraphQLAST,
	getLoc,
	hasPrecedingEslintDisableComment,
	isGraphQLTemplate,
	type GraphqlTemplateExpression,
	type NodeWithLoc,
} from "./utils"

import type { Rule } from "eslint"
import type * as ESTree from "estree"

const ESLINT_DISABLE_COMMENT =
	" eslint-disable-next-line eslint-plugin-relay/unused-fields"

function getGraphQLFieldNames(graphQLAst: DocumentNode) {
	const fieldNames: Record<string, NodeWithLoc> = {}

	visit(graphQLAst, {
		FragmentDefinition(node) {
			const inlineDirective = node.directives?.find(
				(directive) => directive.name.value === "inline"
			)
			if (inlineDirective != null) {
				// An `@inline` fragment declares fields onto its parent node; they are
				// read through that parent by whoever consumes it, which may be another
				// file, so the fields of this definition are not checked here.
				return false
			}
		},
		FragmentSpread(node) {
			// TODO: Ignore fragment spreads that are direct children of query as used in mutation or query definitions.
			if (hasPrecedingEslintDisableComment(node, ESLINT_DISABLE_COMMENT)) {
				return false
			}

			const aliasDirective = node.directives?.find(
				(directive) => directive.name.value === "alias"
			)
			if (aliasDirective == null) {
				return false
			}
			const asArgument = aliasDirective.arguments?.find(
				(argument) => argument.name.value === "as"
			)

			const nameNode =
				asArgument?.value.kind === Kind.STRING ? asArgument.value : node.name

			if (!nameNode.loc) {
				throw new Error(
					"Expected GraphQL AST node to have location information"
				)
			}

			fieldNames[nameNode.value] = { loc: nameNode.loc }
		},
		InlineFragment(node) {
			// TODO: Ignore inline fragments that are direct children of query as used in mutation or query definitions.
			if (hasPrecedingEslintDisableComment(node, ESLINT_DISABLE_COMMENT)) {
				return false
			}

			const aliasDirective = node.directives?.find(
				(directive) => directive.name.value === "alias"
			)
			if (aliasDirective == null) {
				return
			}
			const asArgument = aliasDirective.arguments?.find(
				(argument) => argument.name.value === "as"
			)

			if (asArgument?.value.kind !== Kind.STRING) {
				// relay compiler error
				return
			}

			const nameNode = asArgument.value

			if (!nameNode.loc) {
				throw new Error(
					"Expected GraphQL AST node to have location information"
				)
			}

			fieldNames[nameNode.value] = { loc: nameNode.loc }
		},
		Field(node) {
			// TODO: Ignore fields that are direct children of query as used in mutation or query definitions.
			if (hasPrecedingEslintDisableComment(node, ESLINT_DISABLE_COMMENT)) {
				return false
			}
			const nameNode = node.alias ?? node.name
			if (!nameNode.loc) {
				throw new Error(
					"Expected GraphQL AST node to have location information"
				)
			}
			fieldNames[nameNode.value] = { loc: nameNode.loc }
		},
		OperationDefinition(node) {
			if (
				node.operation === OperationTypeNode.MUTATION
				|| node.operation === OperationTypeNode.SUBSCRIPTION
				|| hasPrecedingEslintDisableComment(node, ESLINT_DISABLE_COMMENT)
			) {
				return false
			}
		},
	})

	return fieldNames
}

function isStringNode(
	node: ESTree.Expression | ESTree.SpreadElement | null | undefined
): node is ESTree.SimpleLiteral {
	return node?.type === "Literal"
}

function isPageInfoField(field: string) {
	switch (field) {
		case "end_cursor":
		case "endCursor":
		case "has_next_page":
		case "has_previous_page":
		case "hasNextPage":
		case "hasPreviousPage":
		case "page_info":
		case "pageInfo":
		case "start_cursor":
		case "startCursor":
			return true
		default:
			return false
	}
}

export const rule: Rule.RuleModule = {
	meta: { type: "problem", docs: {}, schema: [] },
	create(context) {
		let currentMethod: string[] = []
		let foundMemberAccesses = new Set<string>()
		let templateLiterals: GraphqlTemplateExpression[] = []

		function visitGetByPathCall(node: ESTree.CallExpression) {
			// The `getByPath` utility accesses nested fields in the form
			// `getByPath(thing, ['field', 'nestedField'])`.
			const pathArg = node.arguments[1]
			if (pathArg?.type !== "ArrayExpression") {
				return
			}
			pathArg.elements.forEach((element) => {
				if (isStringNode(element) && typeof element.value === "string") {
					foundMemberAccesses.add(element.value)
				}
			})
		}

		function visitDotAccessCall(node: ESTree.CallExpression) {
			// The `dotAccess` utility accesses nested fields in the form
			// `dotAccess(thing, 'field.nestedField')`.
			const pathArg = node.arguments[1]
			if (isStringNode(pathArg) && typeof pathArg.value === "string") {
				pathArg.value.split(".").forEach((element) => {
					foundMemberAccesses.add(element)
				})
			}
		}

		function visitMemberExpression(node: ESTree.MemberExpression) {
			if (node.property.type === "Identifier") {
				foundMemberAccesses.add(node.property.name)
			}
		}

		return {
			Program() {
				currentMethod = []
				foundMemberAccesses = new Set<string>()
				templateLiterals = []
			},
			"Program:exit"() {
				templateLiterals.forEach((templateLiteral) => {
					const graphQLAst = getGraphQLAST(templateLiteral)
					if (!graphQLAst) {
						// ignore nodes with syntax errors, they're handled by rule-graphql-syntax
						return
					}

					const queriedFields = getGraphQLFieldNames(graphQLAst)
					for (const field in queriedFields) {
						if (
							queriedFields[field] != null
							&& !foundMemberAccesses.has(field)
							&& !isPageInfoField(field)
							// Do not warn for unused __typename which can be a workaround
							// when only interested in existence of an object.
							&& field !== "__typename"
							&& field !== "id"
							&& field !== "__id"
						) {
							context.report({
								node: templateLiteral,
								loc: getLoc(context, templateLiteral, queriedFields[field]),
								data: { field },
								message:
									`This queries for the field \`{{ field }}\` but this file does `
									+ "not seem to use it directly.",
							})
						}
					}
				})
			},
			CallExpression(node) {
				if (node.callee.type !== "Identifier") {
					return
				}
				switch (node.callee.name) {
					case "dotAccess":
						visitDotAccessCall(node)
						break
					case "getByPath":
						visitGetByPathCall(node)
						break
				}
			},
			TaggedTemplateExpression(node) {
				if (currentMethod.at(-1) === "getConfigs") {
					return
				}
				if (isGraphQLTemplate(node)) {
					templateLiterals.push(node)
				}
			},
			MemberExpression: visitMemberExpression,
			OptionalMemberExpression: visitMemberExpression,
			ObjectPattern(node) {
				node.properties.forEach((node) => {
					if (
						node.type === "Property"
						&& !node.computed
						&& "name" in node.key
					) {
						foundMemberAccesses.add(node.key.name)
					}
				})
			},
			MethodDefinition(node) {
				if ("name" in node.key) {
					currentMethod.push(node.key.name)
				}
			},
			"MethodDefinition:exit"() {
				currentMethod.pop()
			},
		}
	},
}
