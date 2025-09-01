import { ComparisonNode, getValue } from "@rsql/ast";

import { compare, Field, normalizeString, toString } from "./utils";

export const getComparisonValue = (node: ComparisonNode, fieldSpec: Field): string => {
    const value = getValue(node);

    if (Array.isArray(value)) {
        const normalized = value.map((v) => normalizeString(v, fieldSpec));
        const sorted = normalized.sort((a, b) => compare(a, b, fieldSpec));
        const stringed = sorted.map((v) => toString(v, fieldSpec));
        return stringed.join();
    } else {
        const normalized = normalizeString(value, fieldSpec);
        const stringed = toString(normalized, fieldSpec);
        return stringed;
    }
};

export const getComparisonKey = (node: ComparisonNode, fieldSpec: Field): string => {
    const { left: selector, operator } = node;

    const normalizedSelector = selector.selector;
    const normalizedValue = getComparisonValue(node, fieldSpec);

    return `${normalizedSelector}|${operator}|${normalizedValue}`;
};
