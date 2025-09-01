import { AND, ComparisonNode, ExpressionNode, getSelector, isComparisonNode, OR } from "@rsql/ast";

import { mergeAndFields } from "./mergeAndFields";
import { mergeOrFields } from "./mergeOrFields";
import { chain, FieldSchemas as FieldSchema, flatten, is } from "./utils";

const normalizeGroup = (
    node: ExpressionNode,
    schema: FieldSchema,
    operator: typeof AND | typeof OR
): ExpressionNode | undefined => {
    if (!is(node, operator)) return node;

    const flat = flatten(node, operator);
    const comparisons: ComparisonNode[] = [];
    const others: ExpressionNode[] = [];
    for (const n of flat) (isComparisonNode(n) ? comparisons : others).push(n);

    const byField = new Map<string, ComparisonNode[]>();
    for (const c of comparisons) {
        const fieldName = getSelector(c);

        if (!(fieldName in schema))
            throw new TypeError(`${fieldName} is not allowed by field schema`);

        if (!byField.get(fieldName)) byField.set(fieldName, []);
        byField.get(fieldName)!.push(c);
    }

    const mergedNodes: ExpressionNode[] = [...others];

    for (const [field, list] of byField) {
        const fieldSpec = schema[field];
        const mergedNode =
            operator === AND
                ? mergeAndFields(field, list, fieldSpec)
                : mergeOrFields(field, list, fieldSpec);
        if (!mergedNode) return;
        mergedNodes.push(...mergedNode);
    }

    return chain(mergedNodes, operator);
};

export const normalizeAndGroup = (node: ExpressionNode, schema: FieldSchema) =>
    normalizeGroup(node, schema, AND);
export const normalizeOrGroup = (node: ExpressionNode, schema: FieldSchema) =>
    normalizeGroup(node, schema, OR);
