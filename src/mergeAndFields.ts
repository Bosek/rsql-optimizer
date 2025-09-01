import {
    ComparisonNode,
    createComparisonNode,
    createSelectorNode,
    createValueNode,
    EQ,
    GE,
    getValue,
    GT,
    IN,
    LE,
    LT,
    NEQ,
    OUT,
} from "@rsql/ast";

import {
    Bound,
    compare,
    Field,
    normalizeNodeValue,
    normalizeString,
    toString,
    ValueType,
} from "./utils";

export const mergeAndFields = (
    fieldName: string,
    nodes: ComparisonNode[],
    fieldSpec: Field
): ComparisonNode[] | undefined => {
    let eq: ValueType | undefined;
    let lowerBound: Bound | undefined;
    let upperBound: Bound | undefined;

    const neSet = new Set<ValueType>();
    const inSet = new Set<ValueType>();
    const outSet = new Set<ValueType>();

    for (const node of nodes) {
        const { operator } = node;
        const rawValue = getValue(node);
        const value = normalizeNodeValue(node, fieldSpec);

        switch (operator) {
            case EQ: {
                if (eq !== undefined && compare(value, eq, fieldSpec) !== 0) return;
                eq = value;
                break;
            }
            case NEQ: {
                neSet.add(value);
                break;
            }
            case IN: {
                const values = Array.isArray(rawValue) ? rawValue : [rawValue];
                for (const v of values) inSet.add(normalizeString(v, fieldSpec));
                break;
            }
            case OUT: {
                const values = Array.isArray(rawValue) ? rawValue : [rawValue];
                for (const v of values) outSet.add(normalizeString(v, fieldSpec));
                break;
            }
            case GT:
            case GE: {
                const candidate: Bound = { value, include: operator === GE };
                if (!lowerBound) lowerBound = candidate;
                else {
                    const cmp = compare(value, lowerBound.value, fieldSpec);
                    if (cmp > 0 || (cmp === 0 && candidate.include && !lowerBound.include))
                        lowerBound = candidate;
                }
                break;
            }
            case LT:
            case LE: {
                const candidate: Bound = { value, include: operator === LE };
                if (!upperBound) upperBound = candidate;
                else {
                    const cmp = compare(candidate.value, upperBound.value, fieldSpec);
                    if (cmp < 0 || (cmp === 0 && candidate.include && !upperBound.include))
                        upperBound = candidate;
                }
                break;
            }
        }
    }

    if (eq !== undefined) {
        if (neSet.has(eq) || outSet.has(eq)) return;

        if (lowerBound) {
            const cmp = compare(eq, lowerBound.value, fieldSpec);
            if (cmp < 0 || (cmp === 0 && !lowerBound.include)) return;
        }
        if (upperBound) {
            const cmp = compare(eq, upperBound.value, fieldSpec);
            if (cmp > 0 || (cmp === 0 && !upperBound.include)) return;
        }
        if (inSet.size && !inSet.has(eq)) return;

        return [
            createComparisonNode(
                createSelectorNode(fieldName),
                EQ,
                createValueNode(toString(eq, fieldSpec))
            ),
        ];
    }

    if (inSet.size) {
        for (const v of neSet) inSet.delete(v);
        for (const v of outSet) inSet.delete(v);

        if (lowerBound || upperBound) {
            for (const v of Array.from(inSet)) {
                if (lowerBound) {
                    const cmp = compare(v, lowerBound.value, fieldSpec);
                    if (cmp < 0 || (cmp === 0 && !lowerBound.include)) inSet.delete(v);
                }
                if (upperBound) {
                    const cmp = compare(v, upperBound.value, fieldSpec);
                    if (cmp > 0 || (cmp === 0 && !upperBound.include)) inSet.delete(v);
                }
            }
        }

        if (inSet.size === 0) return;
        if (inSet.size === 1) {
            const only = Array.from(inSet)[0];
            return [
                createComparisonNode(
                    createSelectorNode(fieldName),
                    EQ,
                    createValueNode(toString(only, fieldSpec))
                ),
            ];
        }

        const values = Array.from(inSet)
            .sort((a, b) => compare(a, b, fieldSpec))
            .map((v) => toString(v, fieldSpec));
        return [createComparisonNode(createSelectorNode(fieldName), IN, createValueNode(values))];
    }

    if (lowerBound && upperBound) {
        const cmp = compare(lowerBound.value, upperBound.value, fieldSpec);
        if (cmp > 0) return;
        if (cmp === 0 && (!lowerBound.include || !upperBound.include)) return;

        if (cmp === 0 && lowerBound.include && upperBound.include) {
            if (neSet.has(lowerBound.value) || outSet.has(lowerBound.value)) return;
            return [
                createComparisonNode(
                    createSelectorNode(fieldName),
                    EQ,
                    createValueNode(toString(lowerBound.value, fieldSpec))
                ),
            ];
        }
    }

    const out: ComparisonNode[] = [];
    const selector = createSelectorNode(fieldName);

    if (lowerBound) {
        out.push(
            createComparisonNode(
                selector,
                lowerBound.include ? GE : GT,
                createValueNode(toString(lowerBound.value, fieldSpec))
            )
        );
    }
    if (upperBound) {
        out.push(
            createComparisonNode(
                selector,
                upperBound.include ? LE : LT,
                createValueNode(toString(upperBound.value, fieldSpec))
            )
        );
    }

    for (const v of neSet) {
        out.push(createComparisonNode(selector, NEQ, createValueNode(toString(v, fieldSpec))));
    }

    if (outSet.size) {
        const values = Array.from(outSet)
            .sort((a, b) => compare(a, b, fieldSpec))
            .map((v) => toString(v, fieldSpec));
        out.push(createComparisonNode(selector, OUT, createValueNode(values)));
    }

    return out;
};
