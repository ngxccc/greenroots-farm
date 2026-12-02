# Code Comment Taxonomy

Code tells you how; comments tell you why. Expressive names replace explanatory comments.

| Tier | Form                        | Scope                                                                                    | Rule                                                                       |
| :--- | :-------------------------- | :--------------------------------------------------------------------------------------- | :------------------------------------------------------------------------- |
| 1    | `/** ... */` TSDoc          | Public contract exports (module facades, shared packages, shared test helpers/factories) | Document only invariants, side effects, or edge cases types cannot express |
| 2    | `//` prose                  | Non-obvious rationale, security, concurrency, third-party workarounds                    | Only when the reason is invisible in the code                              |
| 3    | `// TODO(<ticket-id>): ...` | Tracked technical debt                                                                   | Name a real issue/ticket ID and trigger                                    |
| 4    | None                        | Echoing comments, echoing `@param`/`@returns`, dead code, changelog tags, decoration     | Never                                                                      |

## Tier 1

Reserve TSDoc for public contract boundaries where callers need invariants, failure modes, or side effects that TypeScript types cannot express. Module-private `internal/` files and self-explanatory helpers omit TSDoc; never emit mechanical `@param` or `@returns` lines that repeat parameter names or types:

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

Write code and names instead. Git holds history, so no commented-out lines, changelog comments, or author tags. All source comments are English, with no ASCII art, emoji, or separator banners.
