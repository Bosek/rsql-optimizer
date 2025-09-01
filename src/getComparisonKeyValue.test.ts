import { ComparisonNode, getSelector, isComparisonNode } from "@rsql/ast";
import { parse } from "@rsql/parser";

import { getComparisonKey } from "./getComparisonKeyValue";
import { createField } from "./utils";

const fieldSchema = {
    text: createField("string"),
    city: createField("string", true),
    createdAt: createField("date"),
};

const test = (input: string, output: string) => {
    const parsedInput = parse(input);

    expect(isComparisonNode(parsedInput)).toBe(true);
    const key = getComparisonKey(
        parsedInput as ComparisonNode,
        fieldSchema[getSelector(parsedInput as ComparisonNode) as keyof typeof fieldSchema]
    );
    expect(key).toEqual(output);
};

describe("getComparisonKey()", () => {
    it("should return single value", () => test("text==hello", "text|==|hello"));

    it("should return multiple values", () => test("text==(hello,world)", "text|==|hello,world"));
    it("should return sorted multiple values", () =>
        test("text=in=(world,hello)", "text|=in=|hello,world"));

    it("should sort case insensitive string array", () => {
        test("city=in=(Prague,paris,otawa,Amsterdam)", "city|=in=|amsterdam,otawa,paris,prague");
    });
    it("should sort case sensitive string array", () => {
        test("text=in=(Prague,paris,otawa,Amsterdam)", "text|=in=|Amsterdam,Prague,otawa,paris");
    });

    it("should always cast value to string", () => {
        expect(() => parse("text==")).toThrow(SyntaxError);

        test("text==null", "text|==|null");
        test("text==undefined", "text|==|undefined");
        test("text==true", "text|==|true");
    });
});

describe("getComparisonKey() - date handling", () => {
    it("handles ISO date equality", () => {
        const iso = "2020-12-02T15:30:00.000Z";
        test(`createdAt==${iso}`, `createdAt|==|${iso}`);
    });

    it("converts epoch millis to ISO", () => {
        const iso = "2020-12-02T15:30:00.000Z";
        const millis = new Date(iso).getTime();
        test(`createdAt==${millis}`, `createdAt|==|${iso}`);
    });

    it("handles multiple ISO dates and sorts", () => {
        const a = "2020-12-03T15:30:00.000Z";
        const b = "2020-12-02T15:30:00.000Z";
        test(`createdAt==(${a},${b})`, `createdAt|==|${b},${a}`);
    });

    it("handles multiple epoch millis and sorts", () => {
        const aIso = "2020-12-03T15:30:00.000Z";
        const bIso = "2020-12-02T15:30:00.000Z";
        const a = new Date("2020-12-03T15:30:00.000Z").getTime();
        const b = new Date("2020-12-02T15:30:00.000Z").getTime();
        test(`createdAt==(${a},${b})`, `createdAt|==|${bIso},${aIso}`);
    });

    it("handles IN with ISO dates and sorts", () => {
        const a = "2020-12-03T15:30:00.000Z";
        const b = "2020-12-02T15:30:00.000Z";
        test(`createdAt=in=(${a},${b})`, `createdAt|=in=|${b},${a}`);
    });

    it("handles IN with epoch millis and sorts", () => {
        const aIso = "2020-12-03T15:30:00.000Z";
        const bIso = "2020-12-02T15:30:00.000Z";
        const a = new Date("2020-12-03T15:30:00.000Z").getTime();
        const b = new Date("2020-12-02T15:30:00.000Z").getTime();
        test(`createdAt=in=(${a},${b})`, `createdAt|=in=|${bIso},${aIso}`);
    });
});
