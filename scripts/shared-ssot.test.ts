import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const REPO_ROOT = path.resolve(import.meta.dir, "..");
const APP_SCAN_ROOTS = [
  "apps/api/src",
  "apps/storefront/app",
  "apps/storefront/src",
  "apps/backoffice/src",
  "packages/ui/src",
] as const;

function collectSourceFiles(rootRelative: string): string[] {
  const rootAbs = path.join(REPO_ROOT, rootRelative);
  if (!fs.existsSync(rootAbs)) {
    return [];
  }

  const results: string[] = [];
  function walk(dirAbs: string): void {
    for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
      const fullPath = path.join(dirAbs, entry.name);
      if (entry.isDirectory()) {
        if (
          entry.name === "node_modules" ||
          entry.name === "generated" ||
          entry.name === "dist" ||
          entry.name === ".next"
        ) {
          continue;
        }
        walk(fullPath);
        continue;
      }

      if (!entry.name.endsWith(".ts") && !entry.name.endsWith(".tsx")) {
        continue;
      }
      if (
        entry.name.endsWith(".spec.ts") ||
        entry.name.endsWith(".spec.tsx") ||
        entry.name.endsWith(".test.ts") ||
        entry.name.endsWith(".test.tsx") ||
        entry.name === "api-schema.d.ts"
      ) {
        continue;
      }
      results.push(fullPath);
    }
  }

  walk(rootAbs);
  return results.sort();
}

export function evaluateSharedSsot(
  relativePath: string,
  sourceText: string,
): string[] {
  const sourceFile = ts.createSourceFile(
    relativePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
  );
  const violations: string[] = [];

  function visit(node: ts.Node): void {
    if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const specifier = node.moduleSpecifier.text;
      if (
        specifier === "@greenroots/shared" ||
        specifier.startsWith("@greenroots/shared/")
      ) {
        const line =
          sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        violations.push(
          `${relativePath}:${line} re-exports @greenroots/shared instead of importing it at call sites`,
        );
      }
    }

    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      ts.isPropertyAccessExpression(node.initializer) &&
      ts.isIdentifier(node.initializer.expression) &&
      node.initializer.expression.text === "BUSINESS_RULES"
    ) {
      const line =
        sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      violations.push(
        `${relativePath}:${line} aliases BUSINESS_RULES.${node.initializer.name.text} into ${node.name.getText(sourceFile)}`,
      );
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return violations;
}

describe("Shared SSOT Hygiene", () => {
  describe("evaluateSharedSsot", () => {
    it("rejects shared re-exports and local BUSINESS_RULES constant aliases", () => {
      const source = `
        import { BUSINESS_RULES } from "@greenroots/shared";
        export { OrderStatus } from "@greenroots/shared";
        export * from "@greenroots/shared/enums";
        export const MAX_ADDR = BUSINESS_RULES.MAX_USER_ADDRESSES;
        const MIN_VAL = BUSINESS_RULES.MIN_ORDER_VALUE_VND;
      `;

      const violations = evaluateSharedSsot(
        "apps/storefront/src/bad.ts",
        source,
      );

      expect(violations).toHaveLength(4);
      expect(violations[0]).toContain("re-exports @greenroots/shared");
      expect(violations[2]).toContain(
        "aliases BUSINESS_RULES.MAX_USER_ADDRESSES",
      );
    });

    it("allows direct BUSINESS_RULES property access at call sites", () => {
      const source = `
        import { BUSINESS_RULES, OrderStatus } from "@greenroots/shared";
        export function isAtCap(count: number): boolean {
          return count >= BUSINESS_RULES.MAX_USER_ADDRESSES;
        }
        export function isOpen(status: OrderStatus): boolean {
          return status === OrderStatus.PENDING_CONFIRMATION;
        }
      `;

      expect(evaluateSharedSsot("apps/storefront/src/good.ts", source)).toEqual(
        [],
      );
    });
  });

  describe("workspace shared contract usage", () => {
    it("forbids shared re-exports and BUSINESS_RULES aliases across app sources", () => {
      const allViolations: string[] = [];

      for (const root of APP_SCAN_ROOTS) {
        for (const fileAbs of collectSourceFiles(root)) {
          const relativePath = path
            .relative(REPO_ROOT, fileAbs)
            .split(path.sep)
            .join("/");
          const sourceText = fs.readFileSync(fileAbs, "utf8");
          allViolations.push(...evaluateSharedSsot(relativePath, sourceText));
        }
      }

      expect(allViolations).toEqual([]);
    });
  });
});
