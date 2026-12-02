# Code Comment Taxonomy

Code tells you how; comments tell you why. Expressive names replace explanatory comments.

| Tier | Form                        | Scope                                                                                                                              | Rule                                                                       |
| :--- | :-------------------------- | :--------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------- |
| 1    | `/** ... */` TSDoc          | Exported public contracts (`packages/shared`, module facades/interfaces, shared test helpers/factories, exported script utilities) | Document only invariants, side effects, or edge cases types cannot express |
| 2    | `//` prose                  | Non-obvious rationale, security, concurrency, third-party workarounds                                                              | Only when the reason is invisible in the code                              |
| 3    | `// TODO(<ticket-id>): ...` | Tracked technical debt                                                                                                             | Name a real issue/ticket ID and trigger                                    |
| 4    | None                        | Echoing comments, `@param`/`@returns`, `// Invariant:` tags, non-public TSDoc, bare suppressions, dead code, banners               | Never                                                                      |

## Tier 1

Reserve TSDoc for exported public contract boundaries (`packages/shared`, module facades/interfaces, shared test helpers/factories, exported script utilities) where callers need invariants, failure modes, or side effects that TypeScript types cannot express. Never add TSDoc to non-exported symbols, `private` members, `internal/` files, DTOs, controllers, schemas, UI components/routes/stores/hooks, or `.spec`/`.test` files, and never emit mechanical `@param`, `@returns`, `@return`, `@file`, `@module`, `@author`, or `@since` tags:

```ts
/**
 * Calculates the delivery fee from the farm hub; returns `0` when the free-distance threshold is met.
 */
export function calculateShippingFee(
  distanceKm: number,
  subtotalVnd: number,
): number {}
```

## Tier 2

State the decision and the failure it prevents, in one English sentence. A `// WHY:` prefix is optional.

```ts
// Lock batch rows in ascending ID order so concurrent checkouts cannot deadlock.
const rows = await lockBatches(tx, batchIds.sort());

// Fail open when Redis is unavailable so rate limiting cannot take down checkout.
return true;
```

## Tier 3

A TODO names its ticket or a concrete condition:

```ts
// TODO(GF-142): Replace the in-memory cache once Redis cluster mode is provisioned.
```

## Tier 4

Write code and names instead. Git holds history, so no commented-out lines, changelog comments, or author tags. All source comments are English, with no ASCII art, emoji, or separator banners. Never leave `// Invariant:` tag comments, `@ts-ignore`/`@ts-nocheck` outside generated files, bare lint/TS suppressions without `-- <reason>`, or untracked `TODO`/`FIXME`/`HACK`/`XXX` comments.
