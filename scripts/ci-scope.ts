#!/usr/bin/env bun
import { spawnSync } from "node:child_process";
import { GENERATED_CONTRACT_TARGETS } from "../apps/api/scripts/openapi-contracts";

const USAGE = [
  "Usage: bun scripts/ci-scope.ts --base <sha> [--head <ref>] | --all",
  "",
  "Computes GITHUB_OUTPUT job and step execution flags for ci.yml and",
  "security.yml from changed paths, failing closed on empty diffs or git errors.",
  "",
  "Options:",
  "  --base <sha>   Base commit SHA or branch reference",
  "  --head <ref>   Head commit reference (defaults to HEAD)",
  "  --all          Enable every CI and Security Scan gate",
  "  -h, --help     Show this help message",
].join("\n");

export interface CiScope {
  readonly run_all: boolean;
  readonly version_consistency: boolean;
  readonly shared_package: boolean;
  readonly format_check: boolean;
  readonly syncpack: boolean;
  readonly boundaries: boolean;
  readonly types_check: boolean;
  readonly shared_checks: boolean;
  readonly ui_checks: boolean;
  readonly scripts_checks: boolean;
  readonly tailwind: boolean;
  readonly api: boolean;
  readonly database: boolean;
  readonly storefront: boolean;
  readonly backoffice: boolean;
  readonly trivy: boolean;
  readonly bun_audit: boolean;
  readonly codeql_js: boolean;
  readonly codeql_actions: boolean;
}

export const ALL_TRUE_CI_SCOPE: CiScope = {
  run_all: true,
  version_consistency: true,
  shared_package: true,
  format_check: true,
  syncpack: true,
  boundaries: true,
  types_check: true,
  shared_checks: true,
  ui_checks: true,
  scripts_checks: true,
  tailwind: true,
  api: true,
  database: true,
  storefront: true,
  backoffice: true,
  trivy: true,
  bun_audit: true,
  codeql_js: true,
  codeql_actions: true,
};

const FULL_CI_EXACT_FILES = new Set([
  "package.json",
  "bun.lock",
  ".oxlintrc.json",
  ".oxfmtrc.json",
  ".syncpackrc",
  ".dependency-cruiser.cjs",
  "docker-compose.yml",
  ".github/workflows/ci.yml",
]);

const FULL_CI_PREFIXES = [".github/actions/", ".husky/", "packages/shared/"];
const ROOT_TSCONFIG_PATTERN = /^tsconfig[^/]*\.json$/;
const CI_SCOPE_SCRIPT_PATTERN = /^scripts\/ci-scope\.(?:ts|test\.ts)$/;
const TEST_FILE_PATTERN = /\.(?:spec|e2e-spec|test)\.tsx?$/;
const GENERATED_CLIENT_CONTRACT_PATHS = new Set<string>(
  GENERATED_CONTRACT_TARGETS.filter((p) => !p.startsWith("apps/api/")),
);
const IGNORED_OXFMT_PATTERNS = [
  /^CHANGELOG\.md$/,
  /(?:^|\/)(?:api-schema\.d\.ts|api-enums\.ts|openapi\.json|routeTree\.gen\.ts)$/,
  /(?:^|\/)src\/generated\//,
  /(?:^|\/)\.engineered-config\.json$/,
  // Matches .oxfmtrc.json ignorePatterns (`".*/**"`, `"!/.github/**"`).
  /^\.(?!github\/)[^/]+\//,
];

function isFullCiTrigger(filePath: string): boolean {
  if (FULL_CI_EXACT_FILES.has(filePath)) return true;
  if (ROOT_TSCONFIG_PATTERN.test(filePath)) return true;
  if (CI_SCOPE_SCRIPT_PATTERN.test(filePath)) return true;
  return FULL_CI_PREFIXES.some((prefix) => filePath.startsWith(prefix));
}

function isOxfmtTarget(filePath: string): boolean {
  return !IGNORED_OXFMT_PATTERNS.some((pattern) => pattern.test(filePath));
}

function isPackageManifest(filePath: string): boolean {
  return filePath === "package.json" || filePath.endsWith("/package.json");
}

function isGithubWorkflowOrAction(filePath: string): boolean {
  return (
    filePath.startsWith(".github/workflows/") ||
    filePath.startsWith(".github/actions/")
  );
}

export function parseNullDelimitedDiffPaths(rawDiff: string): string[] {
  return rawDiff
    .split("\0")
    .map((entry) => entry.trim().replace(/\\/g, "/"))
    .filter((entry) => entry.length > 0);
}

export function classifyChangedPaths(paths: readonly string[]): CiScope {
  if (paths.length === 0) {
    return ALL_TRUE_CI_SCOPE;
  }

  for (const filePath of paths) {
    if (isFullCiTrigger(filePath)) {
      return ALL_TRUE_CI_SCOPE;
    }
  }

  let versionConsistency = false;
  let formatCheck = false;
  let syncpack = false;
  let boundaries = false;
  let typesCheck = false;
  let uiChecks = false;
  let scriptsChecks = false;
  let tailwind = false;
  let api = false;
  let database = false;
  let storefront = false;
  let backoffice = false;
  let bunAudit = false;

  for (const filePath of paths) {
    if (isOxfmtTarget(filePath)) {
      formatCheck = true;
    }

    if (isPackageManifest(filePath)) {
      versionConsistency = true;
      syncpack = true;
      scriptsChecks = true;
      bunAudit = true;
    }

    if (filePath.startsWith("scripts/version.")) {
      versionConsistency = true;
    }

    if (filePath.startsWith("scripts/check-tailwind-canonical.")) {
      tailwind = true;
    }

    if (
      filePath.startsWith("scripts/") ||
      isGithubWorkflowOrAction(filePath) ||
      TEST_FILE_PATTERN.test(filePath)
    ) {
      scriptsChecks = true;
    }

    if (filePath.startsWith("packages/") || filePath.startsWith("apps/")) {
      boundaries = true;
      scriptsChecks = true;
    }

    if (filePath.startsWith("packages/ui/")) {
      uiChecks = true;
      tailwind = true;
      storefront = true;
      backoffice = true;
    }

    if (
      filePath.startsWith("apps/api/") ||
      GENERATED_CLIENT_CONTRACT_PATHS.has(filePath)
    ) {
      typesCheck = true;
    }

    if (filePath.startsWith("apps/api/")) {
      api = true;
      database = true;
    }

    if (filePath.startsWith("apps/storefront/")) {
      storefront = true;
      tailwind = true;
    }

    if (filePath.startsWith("apps/backoffice/")) {
      backoffice = true;
      tailwind = true;
    }

    if (filePath === ".github/workflows/security.yml") {
      bunAudit = true;
    }
  }

  const sharedPackage =
    formatCheck ||
    syncpack ||
    boundaries ||
    typesCheck ||
    uiChecks ||
    scriptsChecks ||
    tailwind;

  return {
    run_all: false,
    version_consistency: versionConsistency,
    shared_package: sharedPackage,
    format_check: formatCheck,
    syncpack,
    boundaries,
    types_check: typesCheck,
    // packages/shared/** already returns ALL_TRUE_CI_SCOPE early above.
    shared_checks: false,
    ui_checks: uiChecks,
    scripts_checks: scriptsChecks,
    tailwind,
    api,
    database,
    storefront,
    backoffice,
    // Trivy and both CodeQL languages always run to preserve PR SARIF baseline parity with main.
    trivy: true,
    bun_audit: bunAudit,
    codeql_js: true,
    codeql_actions: true,
  };
}

export function formatGithubOutput(scope: CiScope): string {
  const entries = Object.entries(scope) as Array<[keyof CiScope, boolean]>;
  return `${entries.map(([key, enabled]) => `${key}=${enabled}`).join("\n")}\n`;
}

export function detectScopeFromGit(
  baseRef: string,
  headRef: string = "HEAD",
  cwd?: string,
): CiScope {
  if (!baseRef.trim()) {
    return ALL_TRUE_CI_SCOPE;
  }

  // Pass --no-renames so files moved out of a workspace emit both old and new paths.
  const res = spawnSync(
    "git",
    [
      "diff",
      "--name-only",
      "--no-renames",
      "-z",
      baseRef.trim(),
      headRef.trim(),
    ],
    { encoding: "utf8", cwd },
  );
  if (res.status !== 0) {
    return ALL_TRUE_CI_SCOPE;
  }

  const changedPaths = parseNullDelimitedDiffPaths(res.stdout ?? "");
  return classifyChangedPaths(changedPaths);
}

function parseCliArgs(argv: readonly string[]): {
  all: boolean;
  base: string;
  head: string;
} {
  let all = false;
  let base = "";
  let head = "HEAD";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--all") {
      all = true;
    } else if (arg === "--base" && argv[i + 1]) {
      base = argv[i + 1] ?? "";
      i++;
    } else if (arg === "--head" && argv[i + 1]) {
      head = argv[i + 1] ?? "HEAD";
      i++;
    }
  }

  return { all, base, head };
}

if (import.meta.main) {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.includes("--help") || rawArgs.includes("-h")) {
    console.log(USAGE);
    process.exit(0);
  }
  const args = parseCliArgs(rawArgs);
  const scope = args.all
    ? ALL_TRUE_CI_SCOPE
    : detectScopeFromGit(args.base, args.head);
  process.stdout.write(formatGithubOutput(scope));
}
