import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const emptyModule = new URL("./empty-module.mjs", import.meta.url).href;

function resolveAlias(specifier) {
  const relative = specifier.slice(2);
  const absolute = path.join(root, relative);
  const candidates = [absolute, `${absolute}.ts`, `${absolute}.tsx`, `${absolute}.mts`, `${absolute}.js`, `${absolute}.mjs`];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return pathToFileURL(candidate).href;
  }
  return pathToFileURL(absolute).href;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return { format: "module", shortCircuit: true, url: emptyModule };
  }
  if (specifier.startsWith("@/")) {
    return nextResolve(resolveAlias(specifier), context);
  }
  // Next's package entrypoints are extensionless. Node's ESM loader needs the .js file.
  if (specifier.startsWith("next/") && !specifier.endsWith(".js")) {
    return nextResolve(`${specifier}.js`, context);
  }
  return nextResolve(specifier, context);
}
