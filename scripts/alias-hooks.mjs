import { statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * Resolver hooks so Node's built-in TypeScript stripping can import the app's
 * source modules directly:
 *   · `@/foo`      → `src/foo`            (tsconfig path alias)
 *   · `./bar`      → `./bar.ts`           (extensionless relative imports)
 */

const SRC = path.resolve(fileURLToPath(new URL("../src", import.meta.url)));

function firstFile(candidates) {
  for (const candidate of candidates) {
    try {
      if (statSync(candidate).isFile()) return candidate;
    } catch {
      // keep looking
    }
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  let base = null;

  if (specifier.startsWith("@/")) {
    base = path.join(SRC, specifier.slice(2));
  } else if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) {
    base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
  }

  if (base) {
    const file = firstFile([base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]);
    if (file) return nextResolve(pathToFileURL(file).href, context);
  }

  return nextResolve(specifier, context);
}
