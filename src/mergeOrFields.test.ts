import { ExpressionNode, OR } from "@rsql/ast";
import { emit } from "@rsql/emitter";
import { parse } from "@rsql/parser";

import { dedupeAndDeep, dedupeOrDeep } from "./dedupeGroups";
import { normalizeOrGroup } from "./normalizeGroup";
import { removeVerboseOperators } from "./removeVerboseOperators";
import { createField } from "./utils";

const fieldSchema = {
    age: createField("number"),
    name: createField("string"),
    articleIds: createField("number"),
    hobbies: createField("string"),
    createdAt: createField("date"),
};

const process = (input: string): ExpressionNode | undefined => {
    const afterParse = parse(input);

    const noVerbose = removeVerboseOperators(afterParse);
    const deduped = dedupeOrDeep(dedupeAndDeep(noVerbose, fieldSchema), fieldSchema);
    return normalizeOrGroup(deduped, fieldSchema);
};

const expectOutput = (input: string, expected: string) => {
    const node = process(input);
    expect(node).toBeDefined();
    expect(emit(node!)).toEqual(expected);
};

const expectUndefined = (input: string) => {
    const node = process(input);
    expect(node).toBeUndefined();
};

describe("normalizeOrGroup()", () => {
    describe("passthrough and schema validation", () => {
        it.each([
            ["age==18", "age==18"],
            ["name==John", "name==John"],
            ["articleIds==(4,8,2,3)", "articleIds==(4,8,2,3)"],
            ["hobbies==(running,sewing,skiing,gaming)", "hobbies==(running,sewing,skiing,gaming)"],
            ["createdAt==2020-12-02T15:30:00.000Z", "createdAt==2020-12-02T15:30:00.000Z"],
        ])("passes through non-OR comparisons: %s", (input, expected) => {
            expectOutput(input, expected);
        });

        it("allows unknown fields when not in OR group", () => {
            expectOutput("unknown==helloworld", "unknown==helloworld");
        });

        it("throws TypeError for unknown fields inside OR group", () => {
            expect(() => process("age==13,unknown==Helloworld")).toThrow(TypeError);
        });
    });

    describe("operator normalization", () => {
        it.each([
            ["age=ge=18,age=gt=20", "age>=18"],
            ["age=le=30,age=lt=25", "age<=30"],
        ])("removes verbose operators then merges: %s", (input, expected) => {
            expectOutput(input, expected);
        });
    });

    describe("equality and set operations (EQ/IN)", () => {
        it.each([
            ["age==18,age==13", "age=in=(13,18)"],
            ["name==John,name==Jeremy", "name=in=(Jeremy,John)"],
        ])("merges multiple EQ into IN: %s", (input, expected) => {
            expectOutput(input, expected);
        });

        it.each([
            ["age=in=(20,21),age=in=(21,30)", "age=in=(20,21,30)"],
            [
                "hobbies=in=(running,sewing),hobbies=in=(gaming,running)",
                "hobbies=in=(gaming,running,sewing)",
            ],
        ])("unions IN sets: %s", (input, expected) => {
            expectOutput(input, expected);
        });

        it.each([
            ["age==18,age=in=(18,19,30)", "age=in=(18,19,30)"],
            ["name=in=(Zed,Ann),name==Bob,name==Ann", "name=in=(Ann,Bob,Zed)"],
            ["age=in=(21),age==21", "age==21"],
            ["age==18,age==18,age==13", "age=in=(13,18)"],
            ["name=in=(c,b),name=in=(a,b)", "name=in=(a,b,c)"],
        ])("merges and dedupes points: %s", (input, expected) => {
            expectOutput(input, expected);
        });
    });

    describe("bounds union", () => {
        it.each([
            ["age>18,age>20", "age>18"],
            ["age>=18,age>20", "age>=18"],
        ])("lower bounds union picks loosest: %s", (input, expected) => {
            expectOutput(input, expected);
        });

        it.each([
            ["age<=30,age<25", "age<=30"],
            ["age<30,age<=25", "age<30"],
        ])("upper bounds union picks loosest: %s", (input, expected) => {
            expectOutput(input, expected);
        });

        it.each([
            ["age>=2,age>5,age>10", "age>=2"],
            ["age<=50,age<25,age<30", "age<=50"],
            ["age>=10,age>15,age<30,age<=40", "age>=10,age<=40"],
        ])("picks loosest bounds across many: %s", (input, expected) => {
            expectOutput(input, expected);
        });
    });

    describe("bounds with EQ/IN interactions", () => {
        it.each([
            ["age>=18,age==19", "age>=18"],
            ["age<=20,age==20", "age<=20"],
        ])("bounds swallow redundant points: %s", (input, expected) => {
            expectOutput(input, expected);
        });

        it.each([
            ["age>18,age==18", "age>18,age==18"],
            ["age<20,age==20", "age<20,age==20"],
        ])("EQ at the boundary not swallowed for strict bound: %s", (input, expected) => {
            expectOutput(input, expected);
        });

        it.each([
            ["age>=18,age=in=(18,19,30)", "age>=18"],
            ["age<=20,age=in=(20,19,5)", "age<=20"],
        ])("IN fully covered by inclusive bounds: %s", (input, expected) => {
            expectOutput(input, expected);
        });

        it("points between loose bounds are swallowed", () => {
            expectOutput("age>18,age<30,age==25,age==45", "age>18,age<30");
        });
    });

    describe("OUT passthrough", () => {
        it("preserves OUT alongside merged bounds", () => {
            expectOutput("age>18,age=out=(5)", "age>18,age=out=(5)");
        });

        it("preserves multiple OUT comparisons and order", () => {
            expectOutput("age>18,age=out=(5),age=out=(2)", "age>18,age=out=(5),age=out=(2)");
        });

        it("preserves IN and OUT side by side", () => {
            expectOutput("age=in=(5,6),age=out=(5)", "age=in=(5,6),age=out=(5)");
        });
    });

    describe("NEQ interactions", () => {
        it.each(["age!=18,age==18", "age!=18,age=in=(18,19)", "age!=18,age!=19"])(
            "returns undefined on NEQ conflicts: %s",
            (input) => {
                expectUndefined(input);
            }
        );

        it("does not drop single NEQ when OR'ed with other field", () => {
            expectOutput("age!=18,name==Bob", "age!=18,name==Bob");
        });

        it("drops IN when NEQ present; keeps other fields", () => {
            expectOutput("age!=18,age=in=(19,20),name==Bob", "age!=18,name==Bob");
        });

        it("drops EQ when NEQ present; keeps other fields", () => {
            expectOutput("age!=18,age==20,name==Bob", "age!=18,name==Bob");
        });

        it.each([
            ["age!=18,age>10", "age!=18,age>10"],
            ["age!=18,age<=20", "age!=18,age<=20"],
        ])("keeps bounds alongside NEQ: %s", (input, expected) => {
            expectOutput(input, expected);
        });

        it("preserves OUT alongside NEQ", () => {
            expectOutput("age!=18,age=out=(5)", "age!=18,age=out=(5)");
        });
    });

    describe("grouping and nesting", () => {
        it("flattens nested ORs and merges by field", () => {
            expectOutput("age>18,(name==Bob,name==Ann)", "age>18,name=in=(Ann,Bob)");
        });

        it("preserves AND subgroup and merges OR comparisons", () => {
            expectOutput("(age>18;age<30),age==50", "age>18;age<30,age==50");
        });

        it("keeps cross-field OR independent", () => {
            expectOutput("name==Bob,age>18", "name==Bob,age>18");
        });

        it("dedupes inside nested ORs then merges", () => {
            expectOutput("((age==18,age==18),age==13)", "age=in=(13,18)");
        });

        it("does not throw for unknown nested under AND in OR (current behavior)", () => {
            // AND has precedence according to RSQL specs, so parentheses are ignored
            expectOutput("(hobbies==skiing;name==Bob),age>18", "hobbies==skiing;name==Bob,age>18");
        });
    });

    describe("date normalization", () => {
        it("epoch millis equals normalizes to ISO inside OR", () => {
            const millis = new Date("2020-12-02T15:30:00.000Z").getTime();
            expectOutput(`createdAt==${millis},age>0`, "createdAt==2020-12-02T15:30:00.000Z,age>0");
        });

        it("normalizes epoch and ISO across bounds in OR", () => {
            const minMillis = new Date("2020-01-01T00:00:00.000Z").getTime();
            const maxIso = "2020-12-31T23:59:59.000Z";
            expectOutput(
                `createdAt>=${minMillis},createdAt<=${maxIso}`,
                "createdAt>=2020-01-01T00:00:00.000Z,createdAt<=2020-12-31T23:59:59.000Z"
            );
        });
    });
});
