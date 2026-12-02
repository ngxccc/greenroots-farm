/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-deep-package-imports",
      severity: "error",
      comment:
        "Packages are deep modules. Import only from a package's root entry points, never from subfolders.",
      from: {
        pathNot: "^packages/([^/]+)/",
      },
      to: {
        path: "^packages/(?!shared/src/|ui/src/)([^/]+)/[^/]+/.+$",
      },
    },
    {
      name: "no-cross-package-deep-imports",
      severity: "error",
      comment:
        "Packages may only import another package's root entry points, never its subfolder internals.",
      from: {
        path: "^packages/([^/]+)/",
      },
      to: {
        path: "^packages/(?!$1/)(?!shared/src/|ui/src/)([^/]+)/[^/]+/.+$",
      },
    },
    {
      name: "tests-through-entry-points",
      severity: "error",
      comment:
        "Tests under packages/<name>/tests/ must import root entry points, never subfolder internals such as lib/.",
      from: {
        path: "^packages/([^/]+)/tests/",
      },
      to: {
        path: "^packages/(?!shared/src/|ui/src/)([^/]+)/[^/]+/.+$",
        pathNot: "^packages/$1/tests/",
      },
    },
    {
      name: "no-circular",
      severity: "error",
      comment:
        "Dependency cycles create tight coupling and break modular boundaries.",
      from: {
        path: "^packages/",
      },
      to: {
        circular: true,
      },
    },
    {
      name: "no-non-module-api-internal-imports",
      severity: "error",
      comment:
        "API module internal/ folders are private to their owning module and must not be imported from tests, shared code, or other apps/packages.",
      from: {
        pathNot: "^apps/api/src/modules/",
      },
      to: {
        path: "^apps/api/src/modules/[^/]+/internal/",
      },
    },
    {
      name: "no-cross-module-api-internal-imports",
      severity: "error",
      comment: "API modules may not import another module's internal/ files.",
      from: {
        path: "^apps/api/src/modules/([^/]+)/",
      },
      to: {
        path: "^apps/api/src/modules/(?!$1/)[^/]+/internal/",
      },
    },
    {
      name: "no-api-internal-alias-imports",
      severity: "error",
      comment:
        "Never import API module internal/ files via the @/ path alias; external callers must use the module's public facade, and owning modules must use relative ./internal/ imports so depcruise resolves cycles.",
      from: {
        path: "^apps/api/",
      },
      to: {
        path: "^@/modules/[^/]+/internal/",
      },
    },
    {
      name: "no-circular-api-module-internals",
      severity: "error",
      comment:
        "Files inside an API module's internal/ folder must remain acyclic.",
      from: {
        path: "^apps/api/src/modules/[^/]+/internal/",
      },
      to: {
        circular: true,
      },
    },
    {
      name: "no-circular-storefront-features",
      severity: "error",
      comment:
        "Storefront feature slices must remain acyclic (one-directional cross-feature reads).",
      from: {
        path: "^apps/storefront/src/features/",
      },
      to: {
        circular: true,
      },
    },
  ],
  options: {
    doNotFollow: {
      path: ["node_modules"],
    },
    exclude: {
      path: [
        "node_modules",
        "\\.next",
        "dist",
        "build",
        "apps/api/src/generated",
        "apps/api/test/generated",
      ],
    },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["types", "import", "bun", "default"],
      mainFields: ["types", "typings", "main", "module"],
    },
  },
};
