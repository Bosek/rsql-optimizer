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

export const mergeOrFields = (
    fieldName: string,
    nodes: ComparisonNode[],
    fieldSpec: Field
): ComparisonNode[] | undefined => {
    const eqSet = new Set<ValueType>();
    const neSet = new Set<ValueType>();
    const inSet = new Set<ValueType>();
    const lowerBounds: Bound[] = [];
    const upperBounds: Bound[] = [];
    const others: ComparisonNode[] = [];

    for (const node of nodes) {
        const { operator } = node;
        const rawValue = getValue(node);
        const value = normalizeNodeValue(node, fieldSpec);

        switch (operator) {
            case EQ:
                eqSet.add(value);
                break;
            case NEQ:
                neSet.add(value);
                break;
            case IN: {
                const values = Array.isArray(rawValue) ? rawValue : [rawValue];
                for (const v of values) inSet.add(normalizeString(v, fieldSpec));
                break;
            }
            case OUT:
                // Keeping OUT as-is
                others.push(node);
                break;
            case GT:
            case GE:
                lowerBounds.push({ value, include: operator === GE });
                break;
            case LT:
            case LE:
                upperBounds.push({ value, include: operator === LE });
                break;
        }
    }

    const out: ComparisonNode[] = [];
    const selector = createSelectorNode(fieldName);

    if (neSet.size > 1) return;
    if (neSet.size === 1) {
        const only = [...neSet][0];
        if (eqSet.has(only)) return;
        if (inSet.has(only)) return;

        if (eqSet.size) eqSet.clear();
        if (inSet.size) inSet.clear();
        out.push(createComparisonNode(selector, NEQ, createValueNode(toString(only, fieldSpec))));
    }

    if (lowerBounds.length) {
        lowerBounds.sort((a, b) => compare(a.value, b.value, fieldSpec));
        const minValue = lowerBounds[0].value;
        const include = lowerBounds.some(
            (v) => compare(v.value, minValue, fieldSpec) === 0 && v.include
        );
        out.push(
            createComparisonNode(
                selector,
                include ? GE : GT,
                createValueNode(toString(minValue, fieldSpec))
            )
        );

        for (const v of Array.from(eqSet)) {
            const cmp = compare(v, minValue, fieldSpec);
            if (cmp > 0 || (cmp === 0 && include)) eqSet.delete(v);
        }

        for (const v of Array.from(inSet)) {
            const cmp = compare(v, minValue, fieldSpec);
            if (cmp > 0 || (cmp === 0 && include)) inSet.delete(v);
        }
    }

    if (upperBounds.length) {
        upperBounds.sort((a, b) => compare(a.value, b.value, fieldSpec));
        const maxValue = upperBounds[upperBounds.length - 1].value;
        const include = upperBounds.some(
            (v) => compare(v.value, maxValue, fieldSpec) === 0 && v.include
        );
        out.push(
            createComparisonNode(
                selector,
                include ? LE : LT,
                createValueNode(toString(maxValue, fieldSpec))
            )
        );

        for (const v of Array.from(eqSet)) {
            const cmp = compare(v, maxValue, fieldSpec);
            if (cmp < 0 || (cmp === 0 && include)) eqSet.delete(v);
        }

        for (const v of Array.from(inSet)) {
            const cmp = compare(v, maxValue, fieldSpec);
            if (cmp < 0 || (cmp === 0 && include)) inSet.delete(v);
        }
    }

    const points = new Set<ValueType>([...eqSet, ...inSet]);
    if (points.size === 1) {
        const onlyValue = [...points][0];
        out.push(
            createComparisonNode(selector, EQ, createValueNode(toString(onlyValue, fieldSpec)))
        );
    } else if (points.size > 1) {
        const values = Array.from(points)
            .map((v) => toString(v, fieldSpec))
            .sort();
        out.push(createComparisonNode(selector, IN, createValueNode(values)));
    }

    out.push(...others);

    return out;
};
