# Testing & Fixture Standards

## 1. Names

Three levels, in this order:

```ts
// Integration suite
describe("Orders Integration", () => {
  describe("POST /api/v1/orders/checkout", () => {
    it("reserves batch stock when every line item is available", async () => {});
    it("rejects request when requested quantity exceeds available stock", async () => {});
  });
});

// Unit suite
describe("SeasonsService", () => {
  describe("createSeason", () => {
    it("maps PostgreSQL 23514 check violation on seasons_date_range_valid_chk", async () => {});
  });
});
```

- Integration Level 1 is `"<Domain> Integration"` (no `Module` or `E2E` suffixes); Level 2 is `"<METHOD> <route>"` or `"<Feature Group>"` (no `when ...` or parenthetical modifiers).
- Unit Level 1 is `"<Subject>"`; Level 2 is `"<method>"` or `"<Feature Group>"` (fold `when <condition>` into Level 3 instead of nesting `describe("when ...")`).
- Level 3 is `"<active verb> <behavior> [when <condition>]"`. Start `it()`/`test()` with a third-person singular verb (`reserves`, `rejects`, `rotates`; hyphenated verbs such as `short-circuits` are allowed), never `should`, leading adverbs (`silently`, `atomically`), or noun subjects.
- Keep test IDs, HTTP statuses/phrases, and expected outcome error codes (`AUTH_*`, `ORDER_NOT_FOUND`) out of titles; assert them in the body. Input/subject constants (PG SQLSTATE codes such as `23505`/`P0001`, tested dictionary keys in `error-dictionary.spec.ts`, and domain/env constants) remain allowed only when naming the tested input.
- Omit `// Invariant: INV-*` tag comments in tests; express the expected behavior in the `it()` title and assertions, and add a Tier 2 comment citing the concrete ADR/spec file only when non-obvious rationale is needed.

## 2. Factories and Mothers

- Factories: `create<Entity>(db, overrides: Partial<TNewEntity>)` resolve the foreign-key graph themselves (`createProduct`, `createBatch`, `createOrder`).
- Mothers: named domain presets that read at the call site (`ProductMother.standard()`, `BatchMother.nearExpiry()`, `OrderMother.paid()`, `UserMother.admin()`).
- Auth: `createAuthenticatedUser(db, jwtService)` returns `{ user, token, authHeader }`.

## 3. Isolation and SUT Boundary

- The auth module is tested through its HTTP endpoints, because the auth API is the system under test.
- Every other module seeds users through `UserMother` / `createAuthenticatedUser` instead of calling `/auth/register`.
- Seed the minimum graph a test needs: a product and a batch are enough when no order is involved.
- Assert observable behavior (response, persisted row, emitted event), not internal call order.

Each parallel worker owns a dynamically provisioned schema (`test_<timestamp>_<uuid>`) bound through the connection search path:

- Keep shared extensions, functions, and public catalogs resolvable in the hierarchy.
- Reset hooks truncate only tables in the worker's `current_schema()`, with driver-escaped identifiers.
- Scope each parallel E2E worker to a dedicated PostgreSQL schema (`test_<timestamp>_<uuid>`) and a dedicated Redis logical database (`/1..15` parsed from `REDIS_URL`), isolating `RedisService`, `BullModule`, Lua scripts, and rate limiters without `ioredis` `keyPrefix` conflicts.
- Suppress cron schedulers and asynchronous consumers during standard integration runs.
- Teardown runs `DROP SCHEMA IF EXISTS <worker_schema> CASCADE` and closes broker and database connections.

## 4. Contracts

- Import response types from `test/generated/api-schema.d.ts` (`components["schemas"][...]`). Local inline response interfaces drift from the real contract.
- Run `bun run types:sync` after a route or DTO change; the pipeline is defined in ADR-0007.

## 5. Test Helpers and Setup

The test helpers in `apps/api/test/` are part of the standard:

- `helpers/database.helper.ts` provisions the per-worker schema from `test_template`, owns isolated pools, and falls back to `createMockDb()` for unit suites.
- `helpers/app.helper.ts` exposes `createTestApp()` / `teardownTestApp()`, prefixes Redis keys with the worker schema, and registers `ZodValidationPipe` plus `GlobalExceptionFilter`.
- `helpers/auth.helper.ts` exposes `createAuthenticatedUser()` and `createAuthenticatedAdmin()`. The admin helper takes an explicit role so the RBAC matrix stays testable.
- `factories/` holds the factories and mothers from §2.

Use these helpers instead of ad-hoc scripts or manual endpoint probing.

## 6. Commands

| Command            | Scope                             |
| :----------------- | :-------------------------------- |
| `bun run test`     | Monorepo unit suites (in-memory). |
| `bun run test:api` | `apps/api` unit suite.            |
| `bun run test:e2e` | `apps/api/test/` supertest suite. |
| `bun run test:all` | Unit plus E2E.                    |

- Unit-test pure domain logic and calculations.
- Integration-test database constraints, transactions, HTTP contracts, and payment or idempotency flows.
- Every bug fix ships with a regression test that fails before the fix.
- Verify fixes against the real runtime artifact or executed path. Never treat "compiles" or proxy mocks alone as proof.

## 7. Benchmarks

- Live in `benchmarks/` or `test/benchmarks/`, run through one standard command with optional domain filtering.
- Report `task`, `iterations`, `minMs`, `avgMs`, `p50Ms`, `p95Ms`, `p99Ms`, `opsPerSec` as a table or JSON, with no decoration.
- Before reporting or acting on a benchmark number, identify what bounds it and rule out measurement artifacts (warmups, limiters, errors, or non-representative inputs).
