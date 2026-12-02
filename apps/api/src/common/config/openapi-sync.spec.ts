import { describe, expect, it } from "bun:test";
import {
  findContractDrifts,
  GENERATED_CONTRACT_TARGETS,
  type ContractArtifact,
} from "../../../scripts/openapi-contracts";

function makeArtifact(relativePath: string, content: string): ContractArtifact {
  return {
    relativePath,
    absolutePath: `/repo/${relativePath}`,
    content,
  };
}

describe("OpenAPI Contract Sync", () => {
  describe("findContractDrifts", () => {
    it("returns empty drift list when every generated contract matches disk", () => {
      const expected = [
        makeArtifact("apps/api/openapi.json", '{"version":"0.2.1"}\n'),
        makeArtifact(
          "apps/storefront/src/types/api-schema.d.ts",
          "export type paths = {};\n",
        ),
      ];
      const disk = new Map<string, string>([
        ["/repo/apps/api/openapi.json", '{"version":"0.2.1"}\n'],
        [
          "/repo/apps/storefront/src/types/api-schema.d.ts",
          "export type paths = {};\n",
        ],
      ]);

      const drifts = findContractDrifts(
        expected,
        (absolutePath) => disk.get(absolutePath) ?? null,
      );

      expect(drifts).toEqual([]);
    });

    it("reports missing contracts when target file does not exist on disk", () => {
      const expected = [
        makeArtifact("apps/api/openapi.json", "{}\n"),
        makeArtifact("apps/backoffice/src/types/api-schema.d.ts", "types\n"),
      ];
      const disk = new Map<string, string>([
        ["/repo/apps/api/openapi.json", "{}\n"],
      ]);

      const drifts = findContractDrifts(
        expected,
        (absolutePath) => disk.get(absolutePath) ?? null,
      );

      expect(drifts).toEqual([
        {
          relativePath: "apps/backoffice/src/types/api-schema.d.ts",
          reason: "missing",
        },
      ]);
    });

    it("reports outdated contracts when disk content differs from generated content", () => {
      const expected = [
        makeArtifact("apps/api/openapi.json", '{"version":"0.2.1"}\n'),
        makeArtifact("apps/api/test/generated/api-schema.d.ts", "new\n"),
      ];
      const disk = new Map<string, string>([
        ["/repo/apps/api/openapi.json", '{"version":"0.1.0"}\n'],
        ["/repo/apps/api/test/generated/api-schema.d.ts", "new\n"],
      ]);

      const drifts = findContractDrifts(
        expected,
        (absolutePath) => disk.get(absolutePath) ?? null,
      );

      expect(drifts).toEqual([
        {
          relativePath: "apps/api/openapi.json",
          reason: "outdated",
        },
      ]);
    });

    it("includes OpenAPI JSON and all consumer schema targets in canonical target list", () => {
      expect(GENERATED_CONTRACT_TARGETS).toEqual([
        "apps/api/openapi.json",
        "apps/storefront/src/types/api-schema.d.ts",
        "apps/backoffice/src/types/api-schema.d.ts",
        "apps/api/test/generated/api-schema.d.ts",
      ]);
    });
  });
});
