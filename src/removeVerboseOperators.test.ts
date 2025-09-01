import { emit } from "@rsql/emitter";
import { parse } from "@rsql/parser";

import { removeVerboseOperators } from "./removeVerboseOperators";

const test = (input: string, output: string) => {
    const node = removeVerboseOperators(parse(input));

    expect(emit(node)).toEqual(output);
};

describe("removeVerboseOperators()", () => {
    it("should replace =gt= with >=", () => test("test=gt=test", "test>test"));
    it("should replace nested =gt= with >=", () =>
        test("test=gt=test;test=gt=test", "test>test;test>test"));

    it("should replace =ge= with >", () => test("test=ge=test", "test>=test"));
    it("should replace nested ge with >", () =>
        test("test=ge=test;test=ge=test", "test>=test;test>=test"));

    it("should replace =lt= with <=", () => test("test=lt=test", "test<test"));
    it("should replace nested =lt= with <=", () =>
        test("test=lt=test;test=lt=test", "test<test;test<test"));

    it("should replace =le= with <", () => test("test=le=test", "test<=test"));
    it("should replace nested =le= with <", () =>
        test("test=le=test;test=le=test", "test<=test;test<=test"));

    it('should replace "and" with ";"', () =>
        test("test==test and test==test", "test==test;test==test"));
    it('should replace nested "and" with ";"', () =>
        test(
            "test==test and test==test and test==test and test==test",
            "test==test;test==test;test==test;test==test"
        ));

    it('should replace "or" with ","', () =>
        test("test==test or test==test", "test==test,test==test"));
    it('should replace nested "or" with ","', () =>
        test(
            "test==test or test==test or test==test or test==test",
            "test==test,test==test,test==test,test==test"
        ));
});
