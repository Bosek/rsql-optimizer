import { defineConfig } from "tsup";

export default defineConfig([
    {
        entry: { index: "src/node.ts" },
        format: ["esm", "cjs"],
        platform: "node",
        target: "node18",
        dts: { entry: { index: "src/index.ts" } },
        sourcemap: true,
        clean: true,
        treeshake: true,
        minify: false,
        external: ["@rsql/ast"],
        outDir: "dist/node",
    },
    {
        entry: { index: "src/browser.ts" },
        format: ["esm", "cjs", "iife"],
        platform: "browser",
        target: "es2020",
        dts: false,
        sourcemap: true,
        clean: false,
        treeshake: true,
        minify: true,
        external: ["@rsql/ast"],
        define: {
            "process.env.NODE_ENV": JSON.stringify("production"),
        },
        // drop: ["console", "debugger"],
        esbuildOptions(options) {
            options.treeShaking = true;
            options.legalComments = "none";
        },
        outDir: "dist/browser",
    },
]);
