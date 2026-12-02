import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import {
  cruise,
  type IConfiguration,
  type ICruiseResult,
  type IViolation,
} from "dependency-cruiser";

const require = createRequire(import.meta.url);
const boundaryConfig = require("../.dependency-cruiser.cjs") as IConfiguration;

async function cruiseFixture(
  files: Record<string, string>,
  targets: string[],
): Promise<IViolation[]> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "boundaries-test-"));
  try {
    for (const [relativePath, content] of Object.entries(files)) {
      const fullPath = path.join(tmpDir, relativePath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, content, "utf8");
    }

    const res = await cruise(targets, {
      ...boundaryConfig.options,
      baseDir: tmpDir,
      validate: true,
      ruleSet: {
        forbidden: boundaryConfig.forbidden ?? [],
      },
    });

    if (typeof res.output === "string") {
      throw new TypeError("Expected structured ICruiseResult output.");
    }

    const output: ICruiseResult = res.output;
    return output.summary.violations;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

describe("Dependency Boundaries", () => {
  describe("internal boundary rules", () => {
    it("allows relative internal imports inside the owning API domain", async () => {
      const violations = await cruiseFixture(
        {
          "apps/api/src/modules/orders/orders.service.ts":
            'import { x } from "./internal/order-pricing";\nexport const y = x;\n',
          "apps/api/src/modules/orders/internal/order-pricing.ts":
            "export const x = 1;\n",
        },
        ["apps/api/src/modules/orders/orders.service.ts"],
      );

      expect(violations).toEqual([]);
    });

    it("rejects relative internal imports from another API domain", async () => {
      const violations = await cruiseFixture(
        {
          "apps/api/src/modules/payments/bad.ts":
            'import { x } from "../orders/internal/order-pricing";\nexport const y = x;\n',
          "apps/api/src/modules/orders/internal/order-pricing.ts":
            "export const x = 1;\n",
        },
        ["apps/api/src/modules/payments/bad.ts"],
      );

      expect(violations.map((v) => v.rule.name)).toContain(
        "no-cross-module-api-internal-imports",
      );
    });

    it("rejects relative internal imports from outside API domains", async () => {
      const violations = await cruiseFixture(
        {
          "apps/api/test/bad.ts":
            'import { x } from "../src/modules/orders/internal/order-pricing";\nexport const y = x;\n',
          "apps/api/src/modules/orders/internal/order-pricing.ts":
            "export const x = 1;\n",
        },
        ["apps/api/test/bad.ts"],
      );

      expect(violations.map((v) => v.rule.name)).toContain(
        "no-non-module-api-internal-imports",
      );
    });

    it("rejects path-alias imports targeting any API internal folder", async () => {
      const violations = await cruiseFixture(
        {
          "apps/api/src/modules/payments/bad.ts":
            'import { x } from "@/modules/orders/internal/order-pricing";\nexport const y = x;\n',
          "apps/api/test/bad.ts":
            'import { x } from "@/modules/orders/internal/order-pricing";\nexport const y = x;\n',
          "apps/api/src/modules/orders/internal/order-pricing.ts":
            "export const x = 1;\n",
        },
        ["apps/api/src/modules/payments/bad.ts", "apps/api/test/bad.ts"],
      );

      const aliasViolations = violations.filter(
        (v) => v.rule.name === "no-api-internal-alias-imports",
      );
      expect(aliasViolations).toHaveLength(2);
    });

    it("rejects circular imports inside an API internal folder", async () => {
      const violations = await cruiseFixture(
        {
          "apps/api/src/modules/orders/internal/cycle-a.ts":
            'import { b } from "./cycle-b";\nexport const a = b;\n',
          "apps/api/src/modules/orders/internal/cycle-b.ts":
            'import { a } from "./cycle-a";\nexport const b = a;\n',
        },
        ["apps/api/src/modules/orders/internal/cycle-a.ts"],
      );

      expect(violations.map((v) => v.rule.name)).toContain(
        "no-circular-api-module-internals",
      );
    });
  });

  describe("storefront feature rules", () => {
    it("rejects circular imports across storefront feature slices", async () => {
      const violations = await cruiseFixture(
        {
          "apps/storefront/src/features/a/index.ts":
            'import { b } from "../b";\nexport const a = b;\n',
          "apps/storefront/src/features/b/index.ts":
            'import { a } from "../a";\nexport const b = a;\n',
        },
        ["apps/storefront/src/features/a/index.ts"],
      );

      expect(violations.map((v) => v.rule.name)).toContain(
        "no-circular-storefront-features",
      );
    });
  });
});
