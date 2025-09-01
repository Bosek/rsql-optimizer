import { ExpressionNode } from "@rsql/ast";

import { dedupeAndDeep, dedupeOrDeep } from "./dedupeGroups";
import { normalizeAndGroup, normalizeOrGroup } from "./normalizeGroup";
import { removeVerboseOperators } from "./removeVerboseOperators";
import { createField, Field, FieldSchemas, FieldType } from "./utils";

export const optimize = (
    node: ExpressionNode,
    schema: FieldSchemas
): ExpressionNode | undefined => {
    const noVerbose = removeVerboseOperators(node);
    const dedupedAND = dedupeAndDeep(noVerbose, schema);
    const dedupedOR = dedupeOrDeep(dedupedAND, schema);
    const normalizedAND = normalizeAndGroup(dedupedOR, schema);
    if (!normalizedAND) return;
    const normalizedOR = normalizeOrGroup(normalizedAND, schema);
    if (!normalizedOR) return;

    // In case we created some duplicates(might be unnecessary), dedupe again
    const dedupedNormalizedAND = dedupeAndDeep(normalizedOR, schema);
    const dedupedNormalizedOR = dedupeOrDeep(dedupedNormalizedAND, schema);
    return dedupedNormalizedOR;
};

export { createField } from "./utils";
export type { FieldType, Field, FieldSchemas as FieldSchema } from "./utils";
