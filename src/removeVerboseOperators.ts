import {
    AND,
    AND_VERBOSE,
    createComparisonNode,
    createLogicNode,
    ExpressionNode,
    GE,
    GE_VERBOSE,
    GT,
    GT_VERBOSE,
    isComparisonNode,
    isLogicNode,
    LE,
    LE_VERBOSE,
    LT,
    LT_VERBOSE,
    OR,
    OR_VERBOSE,
} from "@rsql/ast";

export const removeVerboseOperators = (node: ExpressionNode): ExpressionNode => {
    if (isLogicNode(node)) {
        const { operator } = node;
        const left = removeVerboseOperators(node.left);
        const right = removeVerboseOperators(node.right);

        switch (operator) {
            case AND_VERBOSE:
                return createLogicNode(left, AND, right);
            case OR_VERBOSE:
                return createLogicNode(left, OR, right);
            default:
                return createLogicNode(left, operator, right);
        }
    }
    if (isComparisonNode(node)) {
        const { left, operator, right } = node;

        switch (operator) {
            case LE_VERBOSE:
                return createComparisonNode(left, LE, right);
            case GE_VERBOSE:
                return createComparisonNode(left, GE, right);
            case LT_VERBOSE:
                return createComparisonNode(left, LT, right);
            case GT_VERBOSE:
                return createComparisonNode(left, GT, right);
            default:
                return node;
        }
    }
    return node;
};
