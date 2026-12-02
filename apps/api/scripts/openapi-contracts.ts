export const GENERATED_CONTRACT_TARGETS = [
  "apps/api/openapi.json",
  "apps/storefront/src/types/api-schema.d.ts",
  "apps/backoffice/src/types/api-schema.d.ts",
  "apps/api/test/generated/api-schema.d.ts",
] as const;

export interface ContractArtifact {
  readonly relativePath: string;
  readonly absolutePath: string;
  readonly content: string;
}

export interface ContractDrift {
  readonly relativePath: string;
  readonly reason: "missing" | "outdated";
}

export function findContractDrifts(
  expected: readonly ContractArtifact[],
  readExisting: (absolutePath: string) => string | null,
): ContractDrift[] {
  const drifts: ContractDrift[] = [];

  for (const artifact of expected) {
    const existing = readExisting(artifact.absolutePath);
    if (existing === null) {
      drifts.push({
        relativePath: artifact.relativePath,
        reason: "missing",
      });
    } else if (existing !== artifact.content) {
      drifts.push({
        relativePath: artifact.relativePath,
        reason: "outdated",
      });
    }
  }

  return drifts;
}
