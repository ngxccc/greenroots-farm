# Code Review Standards

Repo-specific overrides and structural invariants for `/code-review` (complements `.agents/skills/code-review/references/layered-risk-checklist.md`).

## Tool & Noise Boundaries

- **Exclude generated artifacts from primary diff**: `apps/api/openapi.json`, `**/api-schema.d.ts`, `**/snapshot.json`, `bun.lock`.
- **Skip tool-enforced checks**: leave formatting, lint rules, module boundaries, and static type errors to `oxfmt`, `oxlint`, `depcruise` (`bun run lint:boundaries`), and `tsc`.
- **Spot-check generated contracts**: inspect `apps/api/test/generated/api-schema.d.ts` directly (never read raw `openapi.json` line-by-line).

## Repo-Specific Overrides

- **Closed projections**: `.select()` and `.returning()` use explicit column objects (`PROFILE_COLUMNS`, `STAFF_USER_COLUMNS`) instead of full-row selects stripped in memory.
- **Shared SSOT**: enums, roles, error codes, and JSONB contracts come from `@greenroots/shared` without duplicate literals or local aliases; response DTO enums match actual output bounds (`STAFF_ROLES` vs `UserRole`).
- **Controller parity**: use module `<module>.routes.ts` constants, class-level `400`/`500` RFC 9457 decorators, and exact status decorators (`@HttpCode(HttpStatus.OK)` on `200` `POST`s, `403`/`404`/`409`/`422`/`429`).

## Design & Structural Invariants

- **Model the Domain & Type Discipline**: Encode stateful logic and repeated shape assumptions in explicit state machines, tables/registries, or discriminated/branded types so illegal states are unrepresentable; parse external data at boundaries and keep domain logic pure.
- **Minimize Reader Load & Subtract First**: Remove dead weight before adding abstractions, collapse one-caller wrappers, and shrink mutable scope.
- **Clean Cutover (Migrate & Delete in One Wave)**: When introducing a new internal API or target architecture, migrate all callers and delete legacy APIs or throwaway compatibility shims in the same wave.

## Rule → Enforcer

| Rule                                                                   | Enforcer                                              | Scope                                                               |
| :--------------------------------------------------------------------- | :---------------------------------------------------- | :------------------------------------------------------------------ |
| Type safety & strict contracts                                         | `bun run check-types` (`tsc --noEmit`)                | Pre-commit + CI                                                     |
| Static & type-aware lint                                               | `bun run lint` (`oxlint --type-aware`)                | Pre-commit (staged) + CI                                            |
| Formatting                                                             | `bun run format:check` (`oxfmt --check .`)            | Pre-commit + CI                                                     |
| Deep-module, API `internal/`, & Storefront feature cycles              | `bun run lint:boundaries` (`depcruise`)               | Pre-commit + CI (`bun run check`)                                   |
| Pure `.interface.ts` / `.type.ts` / `.constant.ts` (`ADR-0035`)        | `apps/api/src/common/interface-purity.spec.ts`        | `bun run test:api`                                                  |
| API controller routes, error decorators, auth & closed `.select()`     | `apps/api/src/common/controller-contract.spec.ts`     | `bun run test:api`                                                  |
| DB schema `timestamptz` & integer VND columns                          | `apps/api/src/database/schema-hygiene.spec.ts`        | `bun run test:api`                                                  |
| Shared `@greenroots/shared` SSOT (no re-exports / aliases)             | `scripts/shared-ssot.test.ts`                         | `bun run test:scripts` (CI on `apps/**`/`packages/**`)              |
| UI primitives, tokens, assets, trust & security boundaries             | `scripts/ui-primitives-hygiene.test.ts`               | `bun run test:scripts` (CI on `apps/**`/`packages/**`)              |
| Tailwind v4 canonical classes                                          | `bun run check:tailwind`                              | `bun run check` + CI                                                |
| OpenAPI & generated client types sync (`ADR-0007`)                     | `bun run types:check` (`generate-openapi.ts --check`) | `bun run check` + CI (`shared-package`)                             |
| Test naming standard                                                   | `scripts/test-naming.test.ts`                         | `bun run test:scripts`                                              |
| Comment hygiene (Tier 1–4 taxonomy, no bare suppressions, no INV tags) | `scripts/comment-hygiene.test.ts`                     | `bun run test:scripts` (CI on `apps/**`/`packages/**`/`scripts/**`) |
