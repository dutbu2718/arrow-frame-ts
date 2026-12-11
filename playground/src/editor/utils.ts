const FROM_CORE = /import\s*\{([^}]*)\}\s*from\s*["']arrow-frame-ts["'];?/;
const FROM_ARROW_ENTRY = /(["'])arrow-frame-ts\/arrow\1/g;
const ARROW_IMPORT = 'import { fromArrow } from "playground/arrow";';

/** Saved code from before `fromArrow` moved to "playground/arrow": rewrite its import. */
export function migrateImports(code: string): string {
  return code
    .replace(FROM_ARROW_ENTRY, '"playground/arrow"')
    .replace(FROM_CORE, (line, names: string) => {
      const list = names
        .split(",")
        .map((n) => n.trim())
        .filter(Boolean);
      if (!list.includes("fromArrow")) return line;

      const rest = list.filter((n) => n !== "fromArrow");
      return rest.length
        ? `import { ${rest.join(", ")} } from "arrow-frame-ts";\n${ARROW_IMPORT}`
        : ARROW_IMPORT;
    });
}
