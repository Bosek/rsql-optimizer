import { emit } from "@rsql/emitter";
import { parse } from "@rsql/parser";

import { dedupeAndDeep, dedupeOrDeep } from "./dedupeGroups";
import { createField } from "./utils";

const fieldSchema = {
    age: createField("number"),
    numbers: createField("number"),
    test: createField("string", true),
    test2: createField("string", true),
};

const testDedupe = (input: string, output: string) => {
    const parsedInput = parse(input);
    const processedInput = dedupeOrDeep(dedupeAndDeep(parsedInput, fieldSchema), fieldSchema);

    expect(emit(processedInput)).toEqual(output);
};

describe("dedupeGroups()", () => {
    describe("AND deduplication", () => {
        it("removes duplicate comparisons within AND", () => {
            testDedupe("test==test;test==test", "test==test");
            testDedupe("test==test;test2==test2", "test==test;test2==test2");
        });

        it("removes deep duplicates within AND (nested)", () => {
            testDedupe("test==test;test==test;test==test", "test==test");
            testDedupe("test==test;test2==test2;test==test", "test==test;test2==test2");
        });

        it("dedupes arrays/sets within AND (order-insensitive)", () => {
            testDedupe("numbers==(1,2,3);numbers==(2,3,1)", "numbers==(1,2,3)");
        });
    });

    describe("OR deduplication", () => {
        it("removes duplicate comparisons within OR", () => {
            testDedupe("test==test,test==test", "test==test");
            testDedupe("test==test,test2==test2", "test==test,test2==test2");
        });

        it("preserves distinct values for the same field in OR", () => {
            testDedupe("age==13,age==18", "age==13,age==18");
        });

        it("removes deep duplicates within OR (nested)", () => {
            testDedupe("test==test,test==test,test==test", "test==test");
            testDedupe("test==test,test2==test2,test==test", "test==test,test2==test2");
        });

        it("dedupes arrays/sets within OR (order-insensitive)", () => {
            testDedupe("test==(1,2,3),test==(2,3,1)", "test==(1,2,3)");
        });
    });

    describe("Combined AND and OR", () => {
        it("does not dedupe across separate OR branches", () => {
            testDedupe(
                "test==test;test2==test2,test==test;test2==test2",
                "test==test;test2==test2,test==test;test2==test2"
            );
        });

        it("dedupes within both AND and OR where applicable", () => {
            testDedupe("test==test;test==test,test==test;test==test", "test==test");
        });

        it("removes deep duplicates across nested precedence (AND>OR)", () => {
            testDedupe("test==test;test==test,test==test,test2==test2", "test==test,test2==test2");
        });

        it("removes deep duplicates across nested precedence (OR with AND subgroup)", () => {
            testDedupe(
                "test==test,test==test;test==test;test2==test2",
                "test==test,test==test;test2==test2"
            );
        });
    });
});
