import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function fileFor(specifier) {
  const rel = specifier.slice(2);
  const candidates = [rel, `${rel}.ts`, `${rel}.tsx`, `${rel}.js`, `${rel}.mjs`, `${rel}.json`];
  for (const candidate of candidates) {
    const full = join(root, candidate);
    if (existsSync(full)) return full;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return { shortCircuit: true, url: pathToFileURL(join(root, "test/empty.mjs")).href };
  }
  if (specifier === "next/headers") {
    return { shortCircuit: true, url: pathToFileURL(join(root, "test/next-headers.mjs")).href };
  }
  if (specifier.startsWith("@/")) {
    const full = fileFor(specifier);
    if (!full) throw new Error(`Cannot resolve ${specifier}`);
    return nextResolve(pathToFileURL(full).href, context);
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.endsWith(".json")) {
    const source = readFileSync(fileURLToPath(url), "utf8");
    return {
      format: "module",
      shortCircuit: true,
      source: `export default ${source}`,
    };
  }
  return nextLoad(url, context);
}
