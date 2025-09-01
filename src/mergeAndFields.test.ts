import { AND, ExpressionNode } from "@rsql/ast";
import { emit } from "@rsql/emitter";
import { parse } from "@rsql/parser";

import { dedupeAndDeep, dedupeOrDeep } from "./dedupeGroups";
import { normalizeAndGroup } from "./normalizeGroup";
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
    return normalizeAndGroup(deduped, fieldSchema);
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

describe("normalizeAndGroup()", () => {
    describe("passthrough and schema validation", () => {
        it.each([
            ["age==18", "age==18"],
            ["name==John", "name==John"],
            ["articleIds==(4,8,2,3)", "articleIds==(4,8,2,3)"],
            ["hobbies==(running,sewing,skiing,gaming)", "hobbies==(running,sewing,skiing,gaming)"],
            ["createdAt==2020-12-02T15:30:00.000Z", "createdAt==2020-12-02T15:30:00.000Z"],
        ])("passes through non-AND comparisons: %s", (input, expected) => {
            expectOutput(input, expected);
        });

        it("allows unknown fields when not in AND group", () => {
            expectOutput("unknown==helloworld", "unknown==helloworld");
        });

        it("throws TypeError for unknown fields inside AND group", () => {
            expect(() => process("age==13;test==Helloworld")).toThrow(TypeError);
        });
    });

    describe("operator normalization", () => {
        it.each([
            ["age=ge=18;age=gt=20", "age>20"],
            ["age=le=30;age=lt=25", "age<25"],
        ])("removes verbose operators then merges (AND picks strictest): %s", (input, expected) => {
            expectOutput(input, expected);
        });
    });

    describe("equality and set interactions", () => {
        it.each([
            "age==18;age==13",
            "name==John;name==Jeremy",
            "articleIds==(4,8);articleIds==(3,5)",
            "hobbies==(skiing,sewing);hobbies==(gaming)",
            "createdAt==2020-12-02T15:30:00.000Z;createdAt==2020-11-02T15:30:00.000Z",
        ])("detects EQ mismatches within same field -> undefined: %s", (input) => {
            expectUndefined(input);
        });

        it.each([
            ["age!=18;age==18", undefined],
            ["age!=13;age==18", "age==18"],
            ["age!=13;age==18;age!=18", undefined],
            ["age!=13;age==18;age!=15", "age==18"],
        ])("handles EQ with NEQ: %s", (input, expected) =>
            expected ? expectOutput(input, expected) : expectUndefined(input)
        );

        it.each([
            ["age=out=(18);age==18", undefined],
            ["age=out=(17);age==18", "age==18"],
        ])("handles EQ with OUT: %s", (input, expected) =>
            expected ? expectOutput(input, expected) : expectUndefined(input)
        );

        it.each([
            ["age==18;age=in=(17,18,19)", "age==18"],
            ["age==18;age=in=(19,20,21)", undefined],
        ])("handles EQ with IN: %s", (input, expected) =>
            expected ? expectOutput(input, expected) : expectUndefined(input)
        );
    });

    describe("set merging (IN and OUT)", () => {
        it.each([
            ["age=in=(20,21);age=in=(21,21,30)", "age=in=(20,21,30)"],
            ["age=in=(30,31);age=in=(20,21)", "age=in=(20,21,30,31)"],
        ])("merges and sorts IN sets for numbers: %s", (input, expected) => {
            expectOutput(input, expected);
        });

        it.each([
            ["age=out=(20,21);age=out=(30,31)", "age=out=(20,21,30,31)"],
            ["age=out=(20,18,19);age=out=(18)", "age=out=(18,19,20)"],
        ])("merges and sorts OUT sets for numbers: %s", (input, expected) => {
            expectOutput(input, expected);
        });

        it("merges IN for strings and sorts", () => {
            expectOutput(
                "hobbies=in=(running,sewing);hobbies=in=(gaming,running)",
                "hobbies=in=(gaming,running,sewing)"
            );
        });

        it("merges OUT for strings and sorts", () => {
            expectOutput("name=out=(John,Jeremy);name=out=(Alice)", "name=out=(Alice,Jeremy,John)");
        });
    });

    describe("bounds merging, contradictions, and interactions", () => {
        it.each([
            ["age>=18;age<=30", "age>=18;age<=30"],
            ["age>18;age>20", "age>20"],
            ["age<=30;age<25", "age<25"],
            ["age>18;age<=30;age>25", "age>25;age<=30"],
        ])("keeps compatible bounds and chooses most restrictive: %s", (input, expected) => {
            expectOutput(input, expected);
        });

        it.each(["age>18;age<18", "age>=18;age<18", "age>18;age<=18"])(
            "detects contradictory bounds -> undefined: %s",
            (input) => {
                expectUndefined(input);
            }
        );

        it("reduces equal inclusive bounds to EQ", () => {
            expectOutput("age>=18;age<=18", "age==18");
        });

        it("preserves NEQ along with bounds", () => {
            expectOutput("age>=18;age<=20;age!=19", "age>=18;age<=20;age!=19");
        });

        it.each([
            ["age=in=(18,19,20);age>19", "age==20"],
            ["age=in=(18,19);age<18", undefined],
            ["age=in=(20,18,19);age>=18;age<=20", "age=in=(18,19,20)"],
            ["age=in=(18,19,20);age!=19;age=out=(20,21)", "age==18"],
        ])(
            "filters IN by bounds and NEQ/OUT (collapsing to EQ when single remains): %s",
            (input, expected) => (expected ? expectOutput(input, expected) : expectUndefined(input))
        );

        it.each([
            ["age==18;age>=10;age<20", "age==18"],
            ["age==18;age>18", undefined],
            ["age==18;age>=18", "age==18"],
            ["age==18;age<=18", "age==18"],
        ])("handles EQ with bounds (inside/outside): %s", (input, expected) =>
            expected ? expectOutput(input, expected) : expectUndefined(input)
        );

        it("keeps OUT sets alongside bounds", () => {
            expectOutput("age>=18;age<=20;age=out=(18,20)", "age>=18;age<=20;age=out=(18,20)");
        });
    });

    describe("IN/OUT interplay edge cases", () => {
        it("OUT trims IN to EQ (numbers)", () => {
            expectOutput("age=out=(18);age=in=(18,19)", "age==19");
        });

        it("IN filtered to multiple by bounds (numbers)", () => {
            expectOutput("age=in=(10,15,20);age>12;age<25", "age=in=(15,20)");
        });

        it("IN -> EQ after NEQ removal (numbers)", () => {
            expectOutput("age=in=(18,18,19);age!=19", "age==18");
        });

        it("strings: IN filtered by bounds to EQ", () => {
            expectOutput("name=in=(Amy,Adam,Charlie,Chris);name>=B;name<Chris", "name==Charlie");
        });

        it("strings: IN filtered by bounds stays as IN", () => {
            expectOutput(
                "name=in=(Amy,Bob,Charlie,Chris);name>=B;name<=Chris",
                "name=in=(Bob,Charlie,Chris)"
            );
        });
    });

    describe("date normalization", () => {
        it("normalizes dates to ISO and keeps compatible bounds", () => {
            expectOutput(
                "createdAt>=2020-12-02T15:30:00.000Z;createdAt<2020-12-03T00:00:00.000Z",
                "createdAt>=2020-12-02T15:30:00.000Z;createdAt<2020-12-03T00:00:00.000Z"
            );
        });

        it("reduces equal inclusive date bounds to EQ", () => {
            expectOutput(
                "createdAt>=2020-12-02T15:30:00.000Z;createdAt<=2020-12-02T15:30:00.000Z",
                "createdAt==2020-12-02T15:30:00.000Z"
            );
        });

        it("filters IN dates by bounds and collapses to EQ when single remains", () => {
            expectOutput(
                "createdAt=in=(2020-12-02T15:30:00.000Z,2020-12-03T15:30:00.000Z);createdAt>2020-12-02T16:00:00.000Z",
                "createdAt==2020-12-03T15:30:00.000Z"
            );
        });

        it("filters IN dates by OUT dates and collapses to EQ when single remains", () => {
            expectOutput(
                "createdAt=in=(2020-12-02T15:30:00.000Z,2020-12-03T15:30:00.000Z);createdAt=out=(2020-12-02T15:30:00.000Z,2020-12-04T15:30:00.000Z)",
                "createdAt==2020-12-03T15:30:00.000Z"
            );
        });

        it.each([
            [
                "createdAt==2020-12-02T15:30:00.000Z;createdAt>2020-12-02T15:29:59.000Z",
                "createdAt==2020-12-02T15:30:00.000Z",
            ],
            ["createdAt==2020-12-02T15:30:00.000Z;createdAt>2020-12-02T15:30:00.000Z", undefined],
        ])("handles EQ with date bounds (inside/outside): %s", (input, expected) =>
            expected ? expectOutput(input, expected) : expectUndefined(input)
        );

        it("epoch millis equals normalizes to ISO (inside AND)", () => {
            const millis = new Date("2020-12-02T15:30:00.000Z").getTime();
            expectOutput(`createdAt==${millis};age>0`, "createdAt==2020-12-02T15:30:00.000Z;age>0");
        });

        it("epoch millis IN filtered by bounds", () => {
            const a = new Date("2020-12-02T15:30:00.000Z").getTime();
            const b = new Date("2020-12-03T15:30:00.000Z").getTime();
            expectOutput(
                `createdAt=in=(${a},${b});createdAt>2020-12-02T16:00:00.000Z`,
                "createdAt==2020-12-03T15:30:00.000Z"
            );
        });
    });

    describe("derived EQ contradictions", () => {
        it("derived EQ + NEQ contradiction -> undefined", () => {
            expectUndefined("age>=18;age<=18;age!=18");
        });

        it("derived EQ + OUT contradiction -> undefined", () => {
            expectUndefined("age>=18;age<=18;age=out=(18)");
        });

        it("derived EQ + IN missing value -> undefined", () => {
            expectUndefined("age>=18;age<=18;age=in=(17,19)");
        });

        it("strings: derived EQ contradictions with !=/out/in -> undefined", () => {
            expectUndefined("name>=Bob;name<=Bob;name!=Bob");
            expectUndefined("name>=Bob;name<=Bob;name=out=(Bob)");
            expectUndefined("name>=Bob;name<=Bob;name=in=(Ann,Chris)");
        });
    });
});
