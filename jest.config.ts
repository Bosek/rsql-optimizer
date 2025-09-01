import type { Config } from "jest";

const config: Config = {
    testEnvironment: "node",
    extensionsToTreatAsEsm: [".ts"],
    transform: {
        "^.+\\.tsx?$": [
            "ts-jest",
            {
                useESM: true,
                tsconfig: "tsconfig.jest.json",
            },
        ],
    },
    moduleFileExtensions: ["ts", "tsx", "js", "cjs", "mjs", "json"],
    collectCoverageFrom: ["src/**/*.ts"],
};

export default config;
