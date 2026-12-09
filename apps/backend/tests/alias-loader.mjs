import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const backendSrcRoot = path.resolve(import.meta.dirname, "../src");
const sharedRoot = path.resolve(import.meta.dirname, "../../../packages/shared/src");
const sharedEntry = path.join(sharedRoot, "index.ts");

function resolveWithTsExtensions(candidatePath) {
  for (const suffix of ["", ".ts", ".tsx", ".mjs", ".js", "/index.ts", "/index.js"]) {
    const full = `${candidatePath}${suffix}`;
    try {
      if (fs.existsSync(full) && fs.statSync(full).isFile()) {
        return pathToFileURL(full).href;
      }
    } catch {
      // continue
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server") {
      return nextResolve("next/server.js", context);
    }
    if (specifier === "@x-chicken/shared") {
      return { url: pathToFileURL(sharedEntry).href, shortCircuit: true };
    }
    if (specifier.startsWith("@/")) {
      const target = path.join(backendSrcRoot, specifier.slice(2));
      const resolved = resolveWithTsExtensions(target);
      if (resolved) {
        return { url: resolved, shortCircuit: true };
      }
    }
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith("file:") &&
      !specifier.endsWith(".ts") &&
      !specifier.endsWith(".js") &&
      !specifier.endsWith(".mjs")
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const resolved = resolveWithTsExtensions(path.resolve(parentDir, specifier));
      if (resolved) {
        return { url: resolved, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && (url.endsWith(".ts") || url.endsWith(".tsx"))) {
      const filePath = fileURLToPath(url);
      const source = fs.readFileSync(filePath, "utf8");
      const transpiled = ts.transpileModule(source, {
        fileName: filePath,
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
          moduleResolution: ts.ModuleResolutionKind.Bundler,
          esModuleInterop: true,
          jsx: ts.JsxEmit.ReactJSX,
        },
      });
      return {
        format: "module",
        source: transpiled.outputText,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});
