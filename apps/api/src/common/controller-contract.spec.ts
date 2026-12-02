import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const SRC_ROOT = path.resolve(import.meta.dir, "..");
const MODULES_ROOT = path.join(SRC_ROOT, "modules");
const HTTP_METHOD_DECORATORS = new Set([
  "Get",
  "Post",
  "Patch",
  "Put",
  "Delete",
]);

function collectTsFiles(
  dir: string,
  filter: (name: string) => boolean,
): string[] {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "generated" || entry.name === "node_modules") {
        continue;
      }
      results.push(...collectTsFiles(fullPath, filter));
    } else if (entry.isFile() && filter(entry.name)) {
      results.push(fullPath);
    }
  }

  return results.sort();
}

function getDecoratorName(
  decorator: ts.Decorator,
  sourceFile: ts.SourceFile,
): string {
  return ts.isCallExpression(decorator.expression)
    ? decorator.expression.expression.getText(sourceFile)
    : decorator.expression.getText(sourceFile);
}

function hasStringLiteralRouteArg(decorator: ts.Decorator): boolean {
  if (!ts.isCallExpression(decorator.expression)) {
    return false;
  }

  const [firstArg] = decorator.expression.arguments;
  if (!firstArg) {
    return false;
  }
  if (
    ts.isStringLiteral(firstArg) ||
    ts.isNoSubstitutionTemplateLiteral(firstArg)
  ) {
    return true;
  }
  if (ts.isObjectLiteralExpression(firstArg)) {
    return firstArg.properties.some(
      (prop) =>
        ts.isPropertyAssignment(prop) &&
        ts.isIdentifier(prop.name) &&
        prop.name.text === "path" &&
        (ts.isStringLiteral(prop.initializer) ||
          ts.isNoSubstitutionTemplateLiteral(prop.initializer)),
    );
  }
  return false;
}

export function evaluateControllerContract(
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

  for (const statement of sourceFile.statements) {
    if (!ts.isClassDeclaration(statement)) {
      continue;
    }

    const classDecorators = ts.canHaveDecorators(statement)
      ? (ts.getDecorators(statement) ?? [])
      : [];
    const classDecoratorNames = new Set(
      classDecorators.map((d) => getDecoratorName(d, sourceFile)),
    );

    const controllerDecorator = classDecorators.find(
      (d) => getDecoratorName(d, sourceFile) === "Controller",
    );
    if (!controllerDecorator) {
      continue;
    }

    const classLine =
      sourceFile.getLineAndCharacterOfPosition(statement.getStart()).line + 1;

    if (hasStringLiteralRouteArg(controllerDecorator)) {
      violations.push(
        `${relativePath}:${classLine} uses a raw string literal in @Controller(); reference *.routes.ts`,
      );
    }
    if (!classDecoratorNames.has("ApiBadRequestResponseRfc9457")) {
      violations.push(
        `${relativePath}:${classLine} is missing class-level @ApiBadRequestResponseRfc9457()`,
      );
    }
    if (!classDecoratorNames.has("ApiInternalServerErrorResponseRfc9457")) {
      violations.push(
        `${relativePath}:${classLine} is missing class-level @ApiInternalServerErrorResponseRfc9457()`,
      );
    }

    const hasClassAuth =
      classDecoratorNames.has("ApiAuth") || classDecoratorNames.has("Public");

    for (const member of statement.members) {
      if (!ts.isMethodDeclaration(member)) {
        continue;
      }

      const methodDecorators = ts.canHaveDecorators(member)
        ? (ts.getDecorators(member) ?? [])
        : [];
      const routeDecorator = methodDecorators.find((d) =>
        HTTP_METHOD_DECORATORS.has(getDecoratorName(d, sourceFile)),
      );
      if (!routeDecorator) {
        continue;
      }

      const methodName = member.name.getText(sourceFile);
      const methodLine =
        sourceFile.getLineAndCharacterOfPosition(member.getStart()).line + 1;

      if (hasStringLiteralRouteArg(routeDecorator)) {
        violations.push(
          `${relativePath}:${methodLine} (${methodName}) uses a raw string literal in @${getDecoratorName(routeDecorator, sourceFile)}(); reference *.routes.ts`,
        );
      }

      const methodDecoratorNames = new Set(
        methodDecorators.map((d) => getDecoratorName(d, sourceFile)),
      );
      if (
        !hasClassAuth &&
        !methodDecoratorNames.has("ApiAuth") &&
        !methodDecoratorNames.has("Public")
      ) {
        violations.push(
          `${relativePath}:${methodLine} (${methodName}) is missing @ApiAuth() or @Public()`,
        );
      }
    }
  }

  return violations;
}

export function evaluateClosedProjections(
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
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "select" &&
      node.arguments.length === 0
    ) {
      const line =
        sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      violations.push(
        `${relativePath}:${line} calls bare .select() without an explicit column projection`,
      );
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return violations;
}

describe("API Controller Contracts", () => {
  describe("evaluateControllerContract", () => {
    it("rejects raw route strings, missing class error decorators, and unannotated endpoints", () => {
      const badController = `
        @Controller({ path: "orders", version: "1" })
        export class BadController {
          @Get("me")
          list() {}
        }
      `;

      const violations = evaluateControllerContract(
        "apps/api/src/modules/orders/bad.controller.ts",
        badController,
      );

      expect(violations).toHaveLength(5);
    });

    it("allows controllers using route constants, class error decorators, and auth markers", () => {
      const goodController = `
        @Controller({ path: ORDERS_ROUTES.BASE, version: "1" })
        @ApiBadRequestResponseRfc9457()
        @ApiInternalServerErrorResponseRfc9457()
        export class GoodController {
          @Get()
          @ApiAuth(UserRole.CUSTOMER)
          list() {}

          @Post(ORDERS_ROUTES.CHECKOUT)
          @Public()
          create() {}
        }
      `;

      expect(
        evaluateControllerContract(
          "apps/api/src/modules/orders/good.controller.ts",
          goodController,
        ),
      ).toEqual([]);
    });

    it("enforces route constants, error decorators, and auth markers across all domain controllers", () => {
      const controllers = collectTsFiles(MODULES_ROOT, (name) =>
        name.endsWith(".controller.ts"),
      );
      expect(controllers.length).toBeGreaterThan(0);

      const allViolations: string[] = [];
      for (const fileAbs of controllers) {
        const relativePath = path.relative(SRC_ROOT, fileAbs);
        allViolations.push(
          ...evaluateControllerContract(
            relativePath,
            fs.readFileSync(fileAbs, "utf8"),
          ),
        );
      }

      expect(allViolations).toEqual([]);
    });
  });

  describe("evaluateClosedProjections", () => {
    it("rejects bare zero-argument select calls while allowing explicit projections", () => {
      const source = `
        const bad = db.select().from(orders);
        const good = db.select({ id: orders.id }).from(orders);
      `;

      const violations = evaluateClosedProjections(
        "apps/api/src/modules/orders/orders.service.ts",
        source,
      );

      expect(violations).toHaveLength(1);
      expect(violations[0]).toContain("bare .select()");
    });

    it("forbids bare select calls across non-test API sources", () => {
      const sourceFiles = collectTsFiles(
        SRC_ROOT,
        (name) => name.endsWith(".ts") && !name.endsWith(".spec.ts"),
      );
      expect(sourceFiles.length).toBeGreaterThan(0);

      const allViolations: string[] = [];
      for (const fileAbs of sourceFiles) {
        const relativePath = path.relative(SRC_ROOT, fileAbs);
        allViolations.push(
          ...evaluateClosedProjections(
            relativePath,
            fs.readFileSync(fileAbs, "utf8"),
          ),
        );
      }

      expect(allViolations).toEqual([]);
    });
  });
});
