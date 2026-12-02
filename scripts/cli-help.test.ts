import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";
import { runCheckTailwindCli } from "./check-tailwind-canonical";

const REPO_ROOT = path.resolve(import.meta.dir, "..");
const SCRIPTS_DIR = import.meta.dir;

function discoverCliScripts(): string[] {
  return readdirSync(SCRIPTS_DIR, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith(".ts") &&
        !entry.name.endsWith(".test.ts") &&
        !entry.name.endsWith(".spec.ts"),
    )
    .map((entry) => entry.name)
    .sort();
}

describe("Repository CLI Help", () => {
  describe("scripts help flags", () => {
    it("prints usage text and exits cleanly on --help and -h across every CLI script", () => {
      const scripts = discoverCliScripts();
      expect(scripts.length).toBeGreaterThanOrEqual(8);

      for (const fileName of scripts) {
        const relativeScriptPath = `scripts/${fileName}`;
        for (const flag of ["--help", "-h"] as const) {
          const result = spawnSync("bun", [relativeScriptPath, flag], {
            cwd: REPO_ROOT,
            encoding: "utf8",
            env: {
              ...process.env,
              BOTKEEP_API_KEY: "",
              BOTKEEP_WORKLOAD_ID: "",
              GITHUB_OUTPUT: "/dev/null",
            },
          });

          expect(result.status).toBe(0);
          expect(result.stderr.trim()).toBe("");
          expect(result.stdout).toContain("Usage:");
          expect(result.stdout).toContain(relativeScriptPath);
        }
      }
    });
  });

  describe("runCheckTailwindCli", () => {
    it("emits usage text and skips workspace checks when --help is passed", async () => {
      const lines: string[] = [];
      let workerInvoked = false;

      const exitCode = await runCheckTailwindCli(["--help"], {
        writeStdout: (text) => {
          lines.push(text);
        },
        runWorker: async () => {
          workerInvoked = true;
          return [];
        },
      });

      expect(exitCode).toBe(0);
      expect(workerInvoked).toBe(false);
      expect(lines.join("\n")).toContain("Usage:");
    });
  });
});
