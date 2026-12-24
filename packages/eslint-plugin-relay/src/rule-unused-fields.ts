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

type QueriedFieldKind = "fragment" | "operation"

interface QueriedField extends NodeWithLoc {
	kind: QueriedFieldKind
}

type DefinitionContext =
	| { disabled: boolean; kind: "operation"; operation: OperationTypeNode }
	| { kind: "fragment" }

function getGraphQLFieldNames(graphQLAst: DocumentNode) {
	const fieldNames: Record<string, QueriedField> = {}
	const definitionStack: DefinitionContext[] = []

	// Fields of mutation and subscription definitions are never reported,
	// and neither are fields of operations disabled by a comment.
	const isInSkippedDefinition = () => {
		const context = definitionStack.at(-1)
		return (
			context?.kind === "operation"
			&& (context.operation === OperationTypeNode.MUTATION
				|| context.operation === OperationTypeNode.SUBSCRIPTION
				|| context.disabled)
		)
	}

	visit(graphQLAst, {
		FragmentDefinition: {
			enter() {
				definitionStack.push({ kind: "fragment" })
			},
			leave() {
				definitionStack.pop()
			},
		},
		OperationDefinition: {
			enter(node) {
				definitionStack.push({
					kind: "operation",
					operation: node.operation,
					disabled: hasPrecedingEslintDisableComment(
						node,
						ESLINT_DISABLE_COMMENT
					),
				})
			},
			leave() {
				definitionStack.pop()
			},
		},
		FragmentSpread(node) {
			// TODO: Ignore fragment spreads that are direct children of query as used in mutation or query definitions.
			if (hasPrecedingEslintDisableComment(node, ESLINT_DISABLE_COMMENT)) {
				return false
			}
			if (isInSkippedDefinition()) {
				return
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

			fieldNames[nameNode.value] = {
				loc: nameNode.loc,
				kind: definitionStack.at(-1)?.kind ?? "fragment",
			}
		},
		InlineFragment(node) {
			// TODO: Ignore inline fragments that are direct children of query as used in mutation or query definitions.
			if (hasPrecedingEslintDisableComment(node, ESLINT_DISABLE_COMMENT)) {
				return false
			}
			if (isInSkippedDefinition()) {
				return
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

			fieldNames[nameNode.value] = {
				loc: nameNode.loc,
				kind: definitionStack.at(-1)?.kind ?? "fragment",
			}
		},
		Field(node) {
			// TODO: Ignore fields that are direct children of query as used in mutation or query definitions.
			if (hasPrecedingEslintDisableComment(node, ESLINT_DISABLE_COMMENT)) {
				return false
			}
			if (isInSkippedDefinition()) {
				return
			}
			const nameNode = node.alias ?? node.name
			if (!nameNode.loc) {
				throw new Error(
					"Expected GraphQL AST node to have location information"
				)
			}
			fieldNames[nameNode.value] = {
				loc: nameNode.loc,
				kind: definitionStack.at(-1)?.kind ?? "fragment",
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
	| ESTree.FunctionExpression
	| ESTree.MaybeNamedFunctionDeclaration

function collectTopLevelFunctionNames(program: ESTree.Program) {
	const names = new Map<FunctionNode, string>()

	for (const statement of program.body) {
		if (statement.type === "FunctionDeclaration") {
			names.set(statement, statement.id.name)
		} else if (statement.type === "ExportNamedDeclaration") {
			const declaration = statement.declaration
			if (declaration?.type === "FunctionDeclaration") {
				names.set(declaration, declaration.id.name)
			}
		} else if (statement.type === "ExportDefaultDeclaration") {
			const declaration = statement.declaration
			if (declaration.type === "FunctionDeclaration") {
				names.set(declaration, declaration.id?.name ?? "<default>")
			} else if (
				declaration.type === "FunctionExpression"
				|| declaration.type === "ArrowFunctionExpression"
			) {
				names.set(
					declaration,
					declaration.type === "FunctionExpression"
						? (declaration.id?.name ?? "<default>")
						: "<default>"
				)
			}
		}
	}

	return names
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
			"unused-field-in-function":
				"This queries for the field `{{ field }}` but the function it is "
				+ "declared in does not seem to use it directly.",
		},
	},
	create(context) {
		let currentMethod: string[] = []
		let foundMemberAccesses = new Set<string>()
		let readsByScope = new Map<string, Set<string>>()
		let scopeNameCounts = new Map<string, number>()
		let currentScope = "module"
		let topLevelFunctionStack: (null | string)[] = []
		let topLevelFunctionNames = new Map<FunctionNode, string>()
		let templateLiterals: { node: GraphqlTemplateExpression; scope: string }[] =
			[]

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
				const baseName = topLevelFunctionNames.get(node)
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
			Program(node) {
				currentMethod = []
				foundMemberAccesses = new Set<string>()
				readsByScope = new Map<string, Set<string>>()
				scopeNameCounts = new Map<string, number>()
				currentScope = "module"
				topLevelFunctionStack = []
				topLevelFunctionNames = collectTopLevelFunctionNames(node)
				templateLiterals = []
			},
			"Program:exit"() {
				templateLiterals.forEach(({ node: templateLiteral, scope }) => {
					const graphQLAst = getGraphQLAST(templateLiteral)
					if (!graphQLAst) {
						// ignore nodes with syntax errors, they're handled by rule-graphql-syntax
						return
					}

					const queriedFields = getGraphQLFieldNames(graphQLAst)

					for (const field in queriedFields) {
						const queriedField = queriedFields[field]
						if (
							queriedField != null
							&& !isPageInfoField(field)
							// Do not warn for unused __typename which can be a workaround
							// when only interested in existence of an object.
							&& field !== "__typename"
							&& field !== "id"
							&& field !== "__id"
						) {
							// A fragment declared inside a function only counts
							// reads happening in that function; queries and
							// templates outside functions count reads from the
							// whole file.
							const inFunctionFragment =
								scope !== "module" && queriedField.kind === "fragment"
							const used = inFunctionFragment
								? (readsByScope.get(scope)?.has(field) ?? false)
								: foundMemberAccesses.has(field)
							if (!used) {
								context.report({
									node: templateLiteral,
									loc: getLoc(context, templateLiteral, queriedField),
									messageId: inFunctionFragment
										? "unused-field-in-function"
										: "unused-field",
									data: { field },
								})
							}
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
					templateLiterals.push({ node, scope: currentScope })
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
