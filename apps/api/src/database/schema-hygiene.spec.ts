import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const SCHEMAS_ROOT = path.resolve(import.meta.dir, "schemas");
const MONEY_COLUMN_SUFFIX_REGEX = /(?:Price|Fee|Amount)$/;
const FORBIDDEN_MONEY_DRIZZLE_TYPES = new Set([
  "numeric",
  "real",
  "doublePrecision",
]);

function hasWithTimezoneTrue(optionsArg: ts.Expression | undefined): boolean {
  if (!optionsArg || !ts.isObjectLiteralExpression(optionsArg)) {
    return false;
  }

  return optionsArg.properties.some(
    (prop) =>
      ts.isPropertyAssignment(prop) &&
      ts.isIdentifier(prop.name) &&
      prop.name.text === "withTimezone" &&
      prop.initializer.kind === ts.SyntaxKind.TrueKeyword,
  );
}

function getRootCallCalleeName(
  expr: ts.Expression,
  sourceFile: ts.SourceFile,
): string | null {
  let current: ts.Expression = expr;
  while (
    ts.isCallExpression(current) &&
    ts.isPropertyAccessExpression(current.expression)
  ) {
    current = current.expression.expression;
  }
  if (ts.isCallExpression(current) && ts.isIdentifier(current.expression)) {
    return current.expression.getText(sourceFile);
  }
  return null;
}

export function evaluateSchemaHygiene(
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
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "timestamp" &&
      !hasWithTimezoneTrue(node.arguments[0])
    ) {
      const line =
        sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      violations.push(
        `${relativePath}:${line} declares timestamp() without { withTimezone: true }`,
      );
    }

    if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      (MONEY_COLUMN_SUFFIX_REGEX.test(node.name.text) ||
        node.name.text === "amount")
    ) {
      const calleeName = getRootCallCalleeName(node.initializer, sourceFile);
      if (calleeName && FORBIDDEN_MONEY_DRIZZLE_TYPES.has(calleeName)) {
        const line =
          sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        violations.push(
          `${relativePath}:${line} defines money column "${node.name.text}" with ${calleeName}(); use integer()`,
        );
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return violations;
}

describe("Database Schema Hygiene", () => {
  describe("evaluateSchemaHygiene", () => {
    it("rejects naive timestamps and non-integer money columns", () => {
      const badSchema = `
        export const sample = snakeCase.table("sample", {
          paidAt: timestamp(),
          totalAmount: numeric({ precision: 10, scale: 2 }),
          shippingFee: doublePrecision(),
        });
      `;

      const violations = evaluateSchemaHygiene("sample.schema.ts", badSchema);
      expect(violations).toHaveLength(3);
    });

    it("allows timezone-aware timestamps and integer VND money columns", () => {
      const goodSchema = `
        export const sample = snakeCase.table("sample", {
          paidAt: timestamp({ withTimezone: true, mode: "date" }),
          totalAmount: integer().notNull(),
          shippingDistanceKm: numeric({ precision: 6, scale: 2 }),
        });
      `;

      expect(evaluateSchemaHygiene("sample.schema.ts", goodSchema)).toEqual([]);
    });

    it("enforces timezone-aware timestamps and integer money columns across all schema files", () => {
      const schemaFiles = fs
        .readdirSync(SCHEMAS_ROOT)
        .filter((name) => name.endsWith(".schema.ts"))
        .sort();
      expect(schemaFiles.length).toBeGreaterThan(0);

      const allViolations: string[] = [];
      for (const fileName of schemaFiles) {
        const fullPath = path.join(SCHEMAS_ROOT, fileName);
        allViolations.push(
          ...evaluateSchemaHygiene(fileName, fs.readFileSync(fullPath, "utf8")),
        );
      }

      expect(allViolations).toEqual([]);
    });
  });
});
