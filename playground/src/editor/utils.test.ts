import { expect, test } from "vite-plus/test";
import { migrateImports } from "./utils";

test("moves fromArrow from arrow-frame-ts to playground/arrow", () => {
  expect(migrateImports('import { DataFrame, fromArrow } from "arrow-frame-ts";\nrest')).toBe(
    'import { DataFrame } from "arrow-frame-ts";\nimport { fromArrow } from "playground/arrow";\nrest',
  );
  expect(migrateImports('import { fromArrow } from "arrow-frame-ts";')).toBe(
    'import { fromArrow } from "playground/arrow";',
  );
});

test("moves the short-lived arrow-frame-ts/arrow entry", () => {
  expect(migrateImports('import { fromArrow } from "arrow-frame-ts/arrow";')).toBe(
    'import { fromArrow } from "playground/arrow";',
  );
});

test("leaves current code alone", () => {
  const current =
    'import { DataFrame } from "arrow-frame-ts";\nimport { fromArrow } from "playground/arrow";';
  expect(migrateImports(current)).toBe(current);
});
