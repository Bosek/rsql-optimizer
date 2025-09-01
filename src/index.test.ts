import { emit } from "@rsql/emitter";
import { parse } from "@rsql/parser";

import { createField, optimize } from ".";

describe("index", () => {
    it("should export optimize()", () => {
        expect(optimize).toBeDefined();

        const input = "city=in=(Ostrava,Brno,Praha),city=in=(Praha,brno,Ostrava)";
        const parsed = parse(input);
        const optimized = optimize(parsed, {
            age: createField("number"),
            city: createField("string", true),
            createdAt: createField("date"),
            status: createField("string"),
            department: createField("string"),
            salary: createField("number"),
            year: createField("number"),
            genre: createField("string", true),
        });
        if (optimized) {
            const output = emit(optimized);
            console.log(input);
            console.log(output);
        }
    });
});
