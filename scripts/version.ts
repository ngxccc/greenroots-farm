#!/usr/bin/env bun
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const CANDIDATES = [
  "package.json",
  "apps/api/package.json",
  "apps/storefront/package.json",
  "apps/backoffice/package.json",
  "packages/shared/package.json",
  "packages/ui/package.json",
] as const;

export const MANIFESTS = CANDIDATES.filter((path) => existsSync(path));

const USAGE = [
  "Usage: bun scripts/version.ts <check|current|bump> [target]",
  "",
  "Subcommands:",
  "  check                               Verify all workspace manifests match root version",
  "  current                             Print current root version",
  "  bump <x.y.z|patch|minor|major>      Synchronize version across workspace manifests",
  "",
  "Manifests synchronized:",
  ...CANDIDATES.map((path) => `  - ${path} (when present)`),
  "",
  "Note: apps/api/package.json drives the OpenAPI document version at runtime.",
  "",
  "Options:",
  "  -h, --help                          Show this help message",
].join("\n");

export const SEMVER =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

export function readVersion(path: string): string | undefined {
  try {
    const json = JSON.parse(readFileSync(path, "utf8")) as { version?: string };
    return json.version;
  } catch {
    return undefined;
  }
}

export function currentVersion(): string | undefined {
  return readVersion(MANIFESTS[0] ?? "package.json");
}

export function mismatchedManifests(): string[] {
  const root = currentVersion();
  return MANIFESTS.filter((path) => readVersion(path) !== root);
}

export function writeManifest(path: string, version: string): void {
  const content = readFileSync(path, "utf8");
  const updated = content.replace(
    /("version"\s*:\s*)"[^"]+"/,
    `$1"${version}"`,
  );
  writeFileSync(path, updated, "utf8");
}

export function setVersion(version: string): void {
  for (const path of MANIFESTS) {
    console.log(`  Writing v${version} -> ${path}`);
    writeManifest(path, version);
  }
}

export function compareVersions(a: string, b: string): number {
  const clean = (v: string) => v.replace(/^v/, "").split("-")[0] ?? "";
  const left = clean(a).split(".").map(Number);
  const right = clean(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function resolveTarget(
  input: string,
  baseVersion: string = currentVersion() ?? "0.1.0",
): string {
  const cleanInput = input.replace(/^v/, "");
  if (SEMVER.test(cleanInput)) return cleanInput;
  if (input === "patch" || input === "minor" || input === "major") {
    const clean = baseVersion.replace(/^v/, "").split("-")[0] ?? "0.0.0";
    const [major = 0, minor = 0, patch = 0] = clean.split(".").map(Number);
    if (input === "major") return `${major + 1}.0.0`;
    if (input === "minor") return `${major}.${minor + 1}.0`;
    return `${major}.${minor}.${patch + 1}`;
  }
  throw new Error(
    `Invalid version or bump type: ${input}. Expected semver or patch|minor|major.`,
  );
}

if (import.meta.main) {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.includes("--help") || rawArgs.includes("-h")) {
    console.log(USAGE);
    process.exit(0);
  }

  const [mode, target] = rawArgs;

  if (mode === "check") {
    const root = currentVersion();
    const mismatched = mismatchedManifests();
    if (!root || mismatched.length > 0) {
      console.error(
        `version mismatch: ${MANIFESTS[0] ?? "package.json"} is ${root ?? "missing"}`,
      );
      for (const path of mismatched) {
        console.error(`  ${path}: ${readVersion(path) ?? "missing"}`);
      }
      console.error("run: bun scripts/version.ts bump <x.y.z>");
      process.exit(1);
    }
    console.log(`versions aligned at v${root}`);
  } else if (mode === "current") {
    console.log(currentVersion() ?? "0.0.0");
  } else if (mode === "bump") {
    if (!target) {
      console.error(
        "usage: bun scripts/version.ts bump <x.y.z|patch|minor|major>",
      );
      process.exit(1);
    }
    const resolved = resolveTarget(target);
    setVersion(resolved);
    console.log(`wrote v${resolved} to ${MANIFESTS.length} manifests`);
  } else {
    console.error(
      "usage: bun scripts/version.ts check | current | bump <x.y.z|patch|minor|major>",
    );
    process.exit(1);
  }
}
