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
