# Packages as deep modules

Every package under `packages/` is a deep module with a small root interface and private subfolder internals.

```text
packages/
  <name>/
    index.ts        ← entry point (public). Import this from outside.
    client.ts       ← optional additional entry point (public).
    lib/            ← implementation (private, free to import each other).
    tests/          ← co-located tests + fixtures (private, tests import entry points only).
```

Import only through a package's root entry points. Avoid barrel files that re-export an entire subtree through one `index.ts`. Expose small, focused root entry points such as `index.ts`, `client.ts`, or `server.ts`, and keep implementation in subfolders.

## Boundary rules

1. **Entry-point boundary.** Code outside a package may import only that package's root entry points, never files inside subfolders such as `lib/` or `tests/`.
2. **Intra-package freedom.** Implementation files inside the same package may import each other freely.
3. **Tests through entry points.** Files under `<name>/tests/` may import any package's root entry points and their own `tests/` fixtures, never subfolder internals such as `lib/`.
4. **No cycles.** Dependency cycles involving `packages/` are forbidden.

## Running the check

```bash
bun run lint:boundaries
```

`lint:boundaries` is also included in `bun run check`.
