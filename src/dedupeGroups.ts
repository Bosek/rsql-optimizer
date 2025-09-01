import { AND, createLogicNode, getSelector, isComparisonNode, isLogicNode, OR } from "@rsql/ast";

import { getComparisonKey } from "./getComparisonKeyValue";
import { chain, FieldSchemas, flatten, is } from "./utils";

import type { ExpressionNode } from "@rsql/ast";

const dedupe = (
    node: ExpressionNode,
    schema: FieldSchemas,
    operator: typeof AND | typeof OR
): ExpressionNode => {
    if (!is(node, operator)) return node;

    const flat = flatten(node, operator);
    const seen = new Set<string>();
    const unique: ExpressionNode[] = [];

    for (const n of flat) {
        if (isComparisonNode(n)) {
            const fieldName = getSelector(n);

            if (!(fieldName in schema))
                throw new TypeError(`${fieldName} is not allowed by field schema`);
            const fieldSpec = schema[fieldName];

            const key = getComparisonKey(n, fieldSpec);
            if (!seen.has(key)) {
                seen.add(key);
                unique.push(n);
            }
        } else {
            unique.push(n);
        }
    }

    return unique.length ? chain(unique, operator) : node;
};

const dedupeDeep = (
    node: ExpressionNode,
    schema: FieldSchemas,
    operator: typeof AND | typeof OR
): ExpressionNode => {
    if (!isLogicNode(node)) return node;

    const left = dedupeDeep(node.left, schema, operator);
    const right = dedupeDeep(node.right, schema, operator);
    const rebuilt = createLogicNode(left, node.operator, right);
    return is(rebuilt, operator) ? dedupe(rebuilt, schema, operator) : rebuilt;
};

export const dedupeAndDeep = (node: ExpressionNode, schema: FieldSchemas) =>
    dedupeDeep(node, schema, AND);
export const dedupeOrDeep = (node: ExpressionNode, schema: FieldSchemas) =>
    dedupeDeep(node, schema, OR);
