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

type FunctionNode =
	| ESTree.ArrowFunctionExpression
	| ESTree.FunctionDeclaration
	| ESTree.FunctionExpression

function getNodeParent(node: ESTree.Node): ESTree.Node | null {
	return (node as unknown as { parent?: ESTree.Node }).parent ?? null
}

function getTopLevelFunctionName(node: FunctionNode): null | string {
	const parent = getNodeParent(node)
	const isTopLevelNode = (candidate: ESTree.Node | null) =>
		candidate?.type === "Program"
		|| ((candidate?.type === "ExportNamedDeclaration"
			|| candidate?.type === "ExportDefaultDeclaration")
			&& getNodeParent(candidate)?.type === "Program")

	if (node.type === "FunctionDeclaration" && isTopLevelNode(parent)) {
		return node.id?.name ?? "<default>"
	}

	if (
		parent?.type === "VariableDeclarator"
		&& parent.init === node
		&& isTopLevelNode(getNodeParent(parent))
	) {
		return parent.id.type === "Identifier" ? parent.id.name : "<anonymous>"
	}

	if (parent?.type === "ExportDefaultDeclaration" && isTopLevelNode(parent)) {
		return (
			(node.type === "FunctionExpression" ? node.id?.name : undefined)
			?? "<default>"
		)
	}

	return null
}

export const rule: Rule.RuleModule = {
	meta: {
		type: "problem",
		docs: {},
		schema: [],
		messages: {
			"unused-field":
				"This queries for the field `{{ field }}` but this file does "
				+ "not seem to use it directly.",
			"multiple-read-scopes":
				"This GraphQL template's fields are read in multiple scopes ({{ scopes }}). "
				+ "Read each fragment/query in only one top-level function.",
		},
	},
	create(context) {
		let currentMethod: string[] = []
		let foundMemberAccesses = new Set<string>()
		let readsByScope = new Map<string, Set<string>>()
		let scopeNameCounts = new Map<string, number>()
		let currentScope = "module"
		let topLevelFunctionStack: (null | string)[] = []
		let templateLiterals: GraphqlTemplateExpression[] = []

		function recordRead(name: string) {
			foundMemberAccesses.add(name)
			let bucket = readsByScope.get(currentScope)
			if (!bucket) {
				bucket = new Set<string>()
				readsByScope.set(currentScope, bucket)
			}
			bucket.add(name)
		}

		function visitGetByPathCall(node: ESTree.CallExpression) {
			// The `getByPath` utility accesses nested fields in the form
			// `getByPath(thing, ['field', 'nestedField'])`.
			const pathArg = node.arguments[1]
			if (pathArg?.type !== "ArrayExpression") {
				return
			}
			pathArg.elements.forEach((element) => {
				if (isStringNode(element) && typeof element.value === "string") {
					recordRead(element.value)
				}
			})
		}

		function visitDotAccessCall(node: ESTree.CallExpression) {
			// The `dotAccess` utility accesses nested fields in the form
			// `dotAccess(thing, 'field.nestedField')`.
			const pathArg = node.arguments[1]
			if (isStringNode(pathArg) && typeof pathArg.value === "string") {
				pathArg.value.split(".").forEach((element) => {
					recordRead(element)
				})
			}
		}

		function visitMemberExpression(node: ESTree.MemberExpression) {
			if (node.property.type === "Identifier") {
				recordRead(node.property.name)
			}
		}

		function enterFunction(node: FunctionNode) {
			if (currentScope === "module") {
				const baseName = getTopLevelFunctionName(node)
				if (baseName != null) {
					const count = (scopeNameCounts.get(baseName) ?? 0) + 1
					scopeNameCounts.set(baseName, count)
					const name = count === 1 ? baseName : `${baseName} (${count})`
					topLevelFunctionStack.push(currentScope)
					currentScope = name
					return
				}
			}
			topLevelFunctionStack.push(null)
		}

		function exitFunction() {
			const previous = topLevelFunctionStack.pop()
			if (previous != null) {
				currentScope = previous
			}
		}

		return {
			Program() {
				currentMethod = []
				foundMemberAccesses = new Set<string>()
				readsByScope = new Map<string, Set<string>>()
				scopeNameCounts = new Map<string, number>()
				currentScope = "module"
				topLevelFunctionStack = []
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
					const scopesUsed = new Set<string>()
					for (const field in queriedFields) {
						if (
							queriedFields[field] != null
							&& !isPageInfoField(field)
							&& field !== "__typename"
							&& field !== "id"
							&& field !== "__id"
						) {
							for (const [scope, reads] of readsByScope) {
								if (reads.has(field)) {
									scopesUsed.add(scope)
								}
							}
						}
					}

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
								messageId: "unused-field",
								data: { field },
							})
						}
					}

					if (scopesUsed.size > 1) {
						context.report({
							node: templateLiteral,
							messageId: "multiple-read-scopes",
							data: { scopes: [...scopesUsed].sort().join(", ") },
						})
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
						recordRead(node.key.name)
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
			FunctionDeclaration: enterFunction,
			"FunctionDeclaration:exit": exitFunction,
			FunctionExpression: enterFunction,
			"FunctionExpression:exit": exitFunction,
			ArrowFunctionExpression: enterFunction,
			"ArrowFunctionExpression:exit": exitFunction,
		}
	},
}
