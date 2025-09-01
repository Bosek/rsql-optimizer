import { AND, ComparisonNode, createLogicNode, ExpressionNode, isLogicNode, OR } from "@rsql/ast";

import { getComparisonValue } from "./getComparisonKeyValue";

export type FieldType = "number" | "string" | "date";
export type Field = { type: FieldType; caseInsensitive?: boolean };
export type FieldSchemas = {
    [key: string]: Field;
};

export type ValueType = number | string;
export type Bound = { value: ValueType; include: boolean };

export const createField = (type: FieldType, caseInsensitive?: boolean): Field => {
    return { type, caseInsensitive };
};

export const is = (node: ExpressionNode, operator: typeof AND | typeof OR): boolean => {
    return isLogicNode(node) && node.operator === operator;
};

export const flatten = (
    node: ExpressionNode,
    operator: typeof AND | typeof OR
): ExpressionNode[] => {
    return isLogicNode(node) && is(node, operator)
        ? [...flatten(node.left, operator), ...flatten(node.right, operator)]
        : [node];
};

export const chain = (
    nodes: ExpressionNode[],
    operator: typeof AND | typeof OR
): ExpressionNode => {
    if (nodes.length === 1) return nodes[0];
    return nodes.slice(1).reduce((prev, cur) => createLogicNode(prev, operator, cur), nodes[0]);
};

export const normalizeString = (target: any, fieldSpec: Field): ValueType => {
    switch (fieldSpec.type) {
        case "number":
            return Number(target);
        case "string":
            return fieldSpec.caseInsensitive ? String(target).toLowerCase() : String(target);
        case "date":
            return new Date(isNaN(Number(target)) ? String(target) : Number(target)).getTime();
    }
};

export const normalizeNodeValue = (node: ComparisonNode, fieldSpec: Field): ValueType => {
    const value = getComparisonValue(node, fieldSpec);
    return normalizeString(value, fieldSpec);
};

export const toString = (value: number | string, fieldSpec: Field) => {
    if (fieldSpec.type === "date") {
        // Normalize both epoch numbers and ISO-like strings to ISO string
        const n = typeof value === "number" ? value : Number(value);
        const date = Number.isFinite(n) ? new Date(n) : new Date(String(value));
        return date.toISOString();
    }
    return String(value);
};

export const compare = (a: number | string, b: number | string, fieldSpec: Field) => {
    return fieldSpec.type === "string"
        ? a < b
            ? -1
            : a > b
              ? 1
              : 0
        : (a as number) - (b as number);
};
