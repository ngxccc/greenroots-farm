import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const REPO_ROOT = path.resolve(import.meta.dir, "..");

const SCAN_ROOTS = [
  "apps/api/src",
  "apps/api/test",
  "apps/storefront/app",
  "apps/storefront/src",
  "apps/storefront/proxy.ts",
  "apps/backoffice/src",
  "packages/shared/src",
  "packages/ui/src",
  "scripts",
] as const;

const SKIPPED_DIRS = new Set([
  "node_modules",
  ".next",
  "dist",
  "build",
  "generated",
  "drizzle",
  "coverage",
]);

const SKIPPED_FILES = new Set(["routeTree.gen.ts", "api-enums.ts"]);

const MECHANICAL_JSDOC_TAG_REGEX =
  /(?:^|\s|\*)@(?:param|returns?|file|module|author|since|date)\b/m;
const DISALLOWED_TSDOC_PATH_REGEX =
  /(?:\.(?:spec|e2e-spec|test)\.tsx?$|(?:^|\/)internal\/|\.(?:dto|controller|schema)\.ts$|\/schemas\/|^apps\/storefront\/app\/|^apps\/backoffice\/src\/routes\/|\/(?:components|stores|hooks)\/)/;

const INVARIANT_TAG_REGEX = /^\/\/\s*Invariants?:/i;
const SECTION_BANNER_REGEX = /^\/\/\s*(?:[-=─═*#]{3,}|--\s*.+\s*--)/;
const MULTILINE_INVARIANT_TAG_REGEX = /^Invariants?:/i;
const MULTILINE_SECTION_BANNER_REGEX = /^(?:[-=─═*#]{3,}|--\s*.+\s*--)/;
const BANNED_TS_DIRECTIVE_REGEX = /@ts-(?:ignore|nocheck)\b/;
const SUPPRESSION_REGEX =
  /(?:\b(?:oxlint|eslint)-disable(?:-next-line|-line)?\b|@ts-expect-error\b)/;
const SUPPRESSION_REASON_REGEX = /--\s+\S/;
const DEBT_MARKER_REGEX = /\b(?:TODO|FIXME|HACK|XXX)\b/;
const TRACKED_TODO_REGEX = /^\/\/\s*TODO\((?:#\d+|[A-Z]+-\d+)\):\s+\S+/;
const COMMENTED_OUT_CODE_REGEX =
  /^\/\/\s*(?:import\s+.*from\s+['"]|export\s+(?:const|let|function|class|type|interface)\b|(?:const|let|var)\s+[a-zA-Z_$][\w$]*\s*=|return\s+[^/]+;\s*$)/;
const MULTILINE_COMMENTED_OUT_CODE_REGEX =
  /^(?:import\s+.*from\s+['"]|export\s+(?:const|let|function|class|type|interface)\b|(?:const|let|var)\s+[a-zA-Z_$][\w$]*\s*=|return\s+[^/]+;\s*$)/;

interface ExtractedComment {
  readonly pos: number;
  readonly end: number;
  readonly kind: ts.SyntaxKind;
  readonly text: string;
}

function collectSourceFiles(targetAbs: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(targetAbs)) {
    return results;
  }
  if (fs.statSync(targetAbs).isFile()) {
    return [targetAbs];
  }

  for (const entry of fs.readdirSync(targetAbs, { withFileTypes: true })) {
    if (SKIPPED_DIRS.has(entry.name)) {
      continue;
    }
    const fullPath = path.join(targetAbs, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (
      entry.isFile() &&
      (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) &&
      !entry.name.endsWith(".d.ts") &&
      !SKIPPED_FILES.has(entry.name)
    ) {
      results.push(fullPath);
    }
  }

  return results.sort();
}

function extractComments(
  sourceFile: ts.SourceFile,
  sourceText: string,
): ExtractedComment[] {
  const seen = new Map<number, ExtractedComment>();

  function collect(
    ranges: readonly ts.CommentRange[] | undefined,
    maxEnd: number,
  ): void {
    if (!ranges) {
      return;
    }
    for (const range of ranges) {
      if (range.end <= maxEnd && !seen.has(range.pos)) {
        seen.set(range.pos, {
          pos: range.pos,
          end: range.end,
          kind: range.kind,
          text: sourceText.slice(range.pos, range.end),
        });
      }
    }
  }

  function visit(node: ts.Node): void {
    if (ts.isJsxText(node)) {
      return;
    }
    const start = node.getStart(sourceFile);
    if (start > node.pos) {
      collect(ts.getTrailingCommentRanges(sourceText, node.pos), start);
      collect(ts.getLeadingCommentRanges(sourceText, node.pos), start);
    }
    for (const child of node.getChildren(sourceFile)) {
      visit(child);
    }
  }

  visit(sourceFile);
  return [...seen.values()].sort((a, b) => a.pos - b.pos);
}

function isExportedOrPublicMember(
  sourceFile: ts.SourceFile,
  sourceText: string,
  commentPos: number,
): boolean {
  let target: ts.Node | undefined;

  function visit(node: ts.Node): void {
    if (ts.isJsxText(node)) {
      return;
    }
    const start = node.getStart(sourceFile);
    if (start > node.pos) {
      const leading = ts.getLeadingCommentRanges(sourceText, node.pos) ?? [];
      if (
        leading.some(
          (range) => range.pos === commentPos && range.end <= start,
        ) &&
        node.kind !== ts.SyntaxKind.SourceFile &&
        node.kind !== ts.SyntaxKind.SyntaxList
      ) {
        target = node;
      }
    }
    for (const child of node.getChildren(sourceFile)) {
      visit(child);
    }
  }

  visit(sourceFile);
  if (!target) {
    return false;
  }

  let decl: ts.Node | undefined = target;
  while (decl && decl.parent && !ts.isSourceFile(decl.parent)) {
    if (
      ts.isFunctionDeclaration(decl) ||
      ts.isVariableStatement(decl) ||
      ts.isClassDeclaration(decl) ||
      ts.isInterfaceDeclaration(decl) ||
      ts.isTypeAliasDeclaration(decl) ||
      ts.isEnumDeclaration(decl) ||
      ts.isMethodDeclaration(decl) ||
      ts.isMethodSignature(decl) ||
      ts.isPropertyDeclaration(decl) ||
      ts.isPropertySignature(decl) ||
      ts.isGetAccessorDeclaration(decl) ||
      ts.isSetAccessorDeclaration(decl) ||
      ts.isConstructorDeclaration(decl) ||
      ts.isEnumMember(decl) ||
      ts.isExportDeclaration(decl) ||
      ts.isExportAssignment(decl) ||
      ts.isImportDeclaration(decl)
    ) {
      break;
    }
    decl = decl.parent;
  }

  if (!decl || ts.isImportDeclaration(decl)) {
    return false;
  }

  const hasModifier = (node: ts.Node, kind: ts.SyntaxKind): boolean => {
    if (!ts.canHaveModifiers(node)) {
      return false;
    }
    return (ts.getModifiers(node) ?? []).some((mod) => mod.kind === kind);
  };

  if (hasModifier(decl, ts.SyntaxKind.PrivateKeyword)) {
    return false;
  }

  const isTopLevelExported = (node: ts.Node): boolean =>
    Boolean(node.parent && ts.isSourceFile(node.parent)) &&
    (ts.isExportDeclaration(node) ||
      ts.isExportAssignment(node) ||
      hasModifier(node, ts.SyntaxKind.ExportKeyword) ||
      hasModifier(node, ts.SyntaxKind.DefaultKeyword));

  if (ts.isSourceFile(decl.parent)) {
    return isTopLevelExported(decl);
  }

  const isMember =
    ts.isMethodDeclaration(decl) ||
    ts.isMethodSignature(decl) ||
    ts.isPropertyDeclaration(decl) ||
    ts.isPropertySignature(decl) ||
    ts.isGetAccessorDeclaration(decl) ||
    ts.isSetAccessorDeclaration(decl) ||
    ts.isConstructorDeclaration(decl) ||
    ts.isEnumMember(decl);

  if (!isMember) {
    return false;
  }

  const container = decl.parent;
  if (
    (ts.isClassDeclaration(container) ||
      ts.isInterfaceDeclaration(container) ||
      ts.isEnumDeclaration(container)) &&
    isTopLevelExported(container)
  ) {
    return true;
  }

  if (
    ts.isTypeLiteralNode(container) &&
    ts.isTypeAliasDeclaration(container.parent) &&
    isTopLevelExported(container.parent)
  ) {
    return true;
  }

  return false;
}

function extractMultilineCommentLines(commentText: string): string[] {
  return commentText
    .replace(/^\/\*\*?/, "")
    .replace(/\*\/$/, "")
    .split("\n")
    .map((line) => line.replace(/^\s*\*?\s?/, "").trim())
    .filter((line) => line.length > 0);
}

export function evaluateCommentHygiene(
  relativePath: string,
  sourceText: string,
): string[] {
  const normalizedPath = relativePath.replace(/\\/g, "/");
  const scriptKind = normalizedPath.endsWith(".tsx")
    ? ts.ScriptKind.TSX
    : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(
    normalizedPath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );

  const violations: string[] = [];
  const comments = extractComments(sourceFile, sourceText);

  for (const comment of comments) {
    const line = sourceFile.getLineAndCharacterOfPosition(comment.pos).line + 1;
    const text = comment.text;

    if (BANNED_TS_DIRECTIVE_REGEX.test(text)) {
      violations.push(
        `${normalizedPath}:${line} uses banned TypeScript suppression (@ts-ignore / @ts-nocheck)`,
      );
    }

    if (SUPPRESSION_REGEX.test(text) && !SUPPRESSION_REASON_REGEX.test(text)) {
      violations.push(
        `${normalizedPath}:${line} omits "-- <reason>" justification on lint/type suppression`,
      );
    }

    if (DEBT_MARKER_REGEX.test(text) && !TRACKED_TODO_REGEX.test(text)) {
      violations.push(
        `${normalizedPath}:${line} uses untracked debt comment (expected "// TODO(<ticket-id>): <context>")`,
      );
    }

    if (comment.kind === ts.SyntaxKind.MultiLineCommentTrivia) {
      if (text.startsWith("/**")) {
        if (MECHANICAL_JSDOC_TAG_REGEX.test(text)) {
          violations.push(
            `${normalizedPath}:${line} includes mechanical TSDoc tag (@param/@returns/@file/@module/@author/@since)`,
          );
        }
        if (DISALLOWED_TSDOC_PATH_REGEX.test(normalizedPath)) {
          violations.push(
            `${normalizedPath}:${line} places TSDoc in disallowed scope`,
          );
        } else if (
          !isExportedOrPublicMember(sourceFile, sourceText, comment.pos)
        ) {
          violations.push(
            `${normalizedPath}:${line} places TSDoc on non-exported or private declaration`,
          );
        }
      } else {
        for (const innerLine of extractMultilineCommentLines(text)) {
          if (MULTILINE_INVARIANT_TAG_REGEX.test(innerLine)) {
            violations.push(
              `${normalizedPath}:${line} uses forbidden "Invariant:" tag comment`,
            );
          }
          if (MULTILINE_SECTION_BANNER_REGEX.test(innerLine)) {
            violations.push(
              `${normalizedPath}:${line} uses forbidden section/separator banner`,
            );
          }
          if (MULTILINE_COMMENTED_OUT_CODE_REGEX.test(innerLine)) {
            violations.push(
              `${normalizedPath}:${line} contains commented-out code`,
            );
          }
        }
      }
      continue;
    }

    if (INVARIANT_TAG_REGEX.test(text)) {
      violations.push(
        `${normalizedPath}:${line} uses forbidden "// Invariant:" tag comment`,
      );
    }

    if (SECTION_BANNER_REGEX.test(text)) {
      violations.push(
        `${normalizedPath}:${line} uses forbidden section/separator banner`,
      );
    }

    if (COMMENTED_OUT_CODE_REGEX.test(text)) {
      violations.push(`${normalizedPath}:${line} contains commented-out code`);
    }
  }

  return violations;
}

describe("Comment Hygiene Compliance", () => {
  describe("evaluateCommentHygiene", () => {
    it("rejects mechanical TSDoc tags and TSDoc on private or disallowed surfaces", () => {
      const taggedSource = `
        /**
         * Adds two numbers.
         * @param a First number.
         * @returns Sum.
         */
        export function add(a: number, b: number): number {
          return a + b;
        }
      `;
      expect(
        evaluateCommentHygiene("packages/shared/src/math.ts", taggedSource),
      ).toHaveLength(1);

      const nonExportedSource = `
        /** Internal helper */
        function helper(): void {}

        export function outer(): number {
          /** Local variable inside exported function */
          const local = 1;
          return local;
        }

        export class Service {
          /** Private method */
          private secret(): void {}
        }
      `;
      expect(
        evaluateCommentHygiene(
          "apps/api/src/foo.service.ts",
          nonExportedSource,
        ),
      ).toHaveLength(3);

      const disallowedPathSource = `
        /** Explains DTO */
        export class SampleDto {}
      `;
      expect(
        evaluateCommentHygiene(
          "apps/api/src/modules/orders/dto/sample.dto.ts",
          disallowedPathSource,
        ),
      ).toHaveLength(1);
    });

    it("rejects invariant tags, banners, bare suppressions, untracked debt, and commented-out code", () => {
      const sample = [
        "// Invariant: INV-AUTH-1",
        "/* Invariant: INV-AUTH-2 */",
        "// ---- Section ----",
        "/* ---- Section ---- */",
        "// @ts-ignore",
        "// oxlint-disable-next-line typescript/only-throw-error",
        "// TODO: fix later",
        "// const oldValue = 42;",
        "/* const deadValue = 99; */",
        "export const value = 1;",
      ].join("\n");

      const violations = evaluateCommentHygiene(
        "apps/api/src/sample.spec.ts",
        sample,
      );
      expect(violations).toHaveLength(9);
    });

    it("allows Tier 1 contract TSDoc, Tier 2 rationale, tracked TODOs, justified suppressions, and JSX text", () => {
      const validTsx = `
        /**
         * Returns 0 when the free-distance threshold is met.
         */
        export function calculateFee(): number {
          // Fail open when Redis stalls so checkout stays available.
          // TODO(#142): Replace fallback once cluster mode is provisioned.
          // oxlint-disable-next-line unicorn/require-post-message-target-origin -- BroadcastChannel omits targetOrigin.
          return 0;
        }

        export function SampleView() {
          const sample = "/* fake */ // Invariant: INV-1";
          const tpl = \`value \${1} // const fake = 1;\`;
          return (
            <div>
              <span>// not a comment</span>
              <span>{sample}{tpl}</span>
            </div>
          );
        }
      `;

      expect(
        evaluateCommentHygiene("packages/shared/src/sample.tsx", validTsx),
      ).toEqual([]);
    });
  });

  describe("monorepo comment hygiene", () => {
    it("enforces Tier 1 through Tier 4 comment rules across every workspace source file", () => {
      const allViolations: string[] = [];

      for (const root of SCAN_ROOTS) {
        for (const fileAbs of collectSourceFiles(path.join(REPO_ROOT, root))) {
          const rel = path
            .relative(REPO_ROOT, fileAbs)
            .split(path.sep)
            .join("/");
          const content = fs.readFileSync(fileAbs, "utf8");
          allViolations.push(...evaluateCommentHygiene(rel, content));
        }
      }

      expect(allViolations).toEqual([]);
    });
  });
});
