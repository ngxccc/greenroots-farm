import { readFileSync } from "node:fs";

interface PackageManifest {
  version?: string;
}

const FALLBACK_VERSION = "0.0.0";

export function readApiVersion(): string {
  try {
    const manifest = JSON.parse(
      readFileSync(new URL("../../../package.json", import.meta.url), "utf8"),
    ) as PackageManifest;

    return manifest.version ?? FALLBACK_VERSION;
  } catch {
    return FALLBACK_VERSION;
  }
}

export const API_VERSION = readApiVersion();
