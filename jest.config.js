const appPackageAliases = {
  "^@api/(.*)$": "<rootDir>/packages/api/$1",
  "^@hooks/(.*)$": "<rootDir>/packages/hooks/$1",
  "^@i18n$": "<rootDir>/packages/i18n/index.ts",
  "^@i18n/(.*)$": "<rootDir>/packages/i18n/$1",
  "^@lib/(.*)$": "<rootDir>/packages/lib/$1",
  "^@ui/(.*)$": "<rootDir>/packages/ui/$1",
  "^@packages/api/(.*)$": "<rootDir>/packages/api/$1",
  "^@packages/components/(.*)$": "<rootDir>/packages/ui/$1",
  "^@packages/hooks/(.*)$": "<rootDir>/packages/hooks/$1",
  "^@packages/i18n$": "<rootDir>/packages/i18n/index.ts",
  "^@packages/i18n/(.*)$": "<rootDir>/packages/i18n/$1",
  "^@packages/lib/(.*)$": "<rootDir>/packages/lib/$1",
  "^@packages/reducers/(.*)$": "<rootDir>/packages/lib/reducers/$1",
  "^@packages/styles/(.*)$": "<rootDir>/packages/ui/styles/$1",
  "^@packages/types/(.*)$": "<rootDir>/packages/lib/types/$1",
  "^@assets/(.*)$": "<rootDir>/packages/assets/$1",
};

const project = (displayName, roots, moduleNameMapper = {}) => ({
  displayName,
  rootDir: ".",
  preset: "ts-jest",
  testEnvironment: "node",
  roots,
  testMatch: [
    "**/__tests__/**/*.[jt]s?(x)",
    "**/*.test.[jt]s?(x)",
    "**/*.spec.[jt]s?(x)",
  ],
  testPathIgnorePatterns: [
    // BlockNote block specifications are production modules, not test suites.
    "<rootDir>/packages/lib/blockpack/specs/",
    // Playwright suites run through their app's Playwright config.
    "/test/e2e/",
    "/test/performance/",
  ],
  transform: {
    "^.+\\.tsx?$": ["ts-jest", { tsconfig: { jsx: "react-jsx" } }],
  },
  moduleNameMapper: {
    // Jest runs CommonJS; use the same parser's published UMD build.
    "^marked$": "<rootDir>/node_modules/marked/lib/marked.umd.js",
    ...moduleNameMapper,
  },
});

const packageProject = (name, packageAliases) =>
  project(name, [`<rootDir>/packages/${name}`], packageAliases);

export default {
  projects: [
    project("web", ["<rootDir>/apps/web/src", "<rootDir>/apps/web/test"], {
      ...appPackageAliases,
      "^@/(.*)$": "<rootDir>/apps/web/src/$1",
      "^@test/(.*)$": "<rootDir>/apps/web/test/$1",
    }),
    project(
      "desktop",
      [
        "<rootDir>/apps/desktop/src",
        "<rootDir>/apps/desktop/sidecars/driver",
        "<rootDir>/apps/desktop/test",
      ],
      {
        ...appPackageAliases,
        "^@/(.*)$": "<rootDir>/apps/desktop/src/$1",
        "^@sidecar/(.*)$": "<rootDir>/apps/desktop/sidecars/driver/$1",
        "^@test/(.*)$": "<rootDir>/apps/desktop/test/$1",
        "^@wdio/tauri-plugin$": "<rootDir>/apps/desktop/src/wdioPlugin.stub.ts",
      }
    ),
    packageProject("api", {
      "^@api/(.*)$": "<rootDir>/packages/api/$1",
      "^@lib/(.*)$": "<rootDir>/packages/lib/$1",
    }),
    packageProject("hooks", {
      "^@api/(.*)$": "<rootDir>/packages/api/$1",
      "^@assets/(.*)$": "<rootDir>/packages/assets/$1",
      "^@hooks/(.*)$": "<rootDir>/packages/hooks/$1",
      "^@i18n$": "<rootDir>/packages/i18n/index.ts",
      "^@i18n/(.*)$": "<rootDir>/packages/i18n/$1",
      "^@lib/(.*)$": "<rootDir>/packages/lib/$1",
    }),
    packageProject("i18n", {
      "^@api/(.*)$": "<rootDir>/packages/api/$1",
      "^@i18n$": "<rootDir>/packages/i18n/index.ts",
      "^@i18n/(.*)$": "<rootDir>/packages/i18n/$1",
      "^@lib/(.*)$": "<rootDir>/packages/lib/$1",
    }),
    packageProject("lib", {
      "^@lib/(.*)$": "<rootDir>/packages/lib/$1",
    }),
    packageProject("ui", {
      "^@api/(.*)$": "<rootDir>/packages/api/$1",
      "^@hooks/(.*)$": "<rootDir>/packages/hooks/$1",
      "^@i18n$": "<rootDir>/packages/i18n/index.ts",
      "^@i18n/(.*)$": "<rootDir>/packages/i18n/$1",
      "^@lib/(.*)$": "<rootDir>/packages/lib/$1",
      "^@ui/(.*)$": "<rootDir>/packages/ui/$1",
    }),
    project("repo", ["<rootDir>/test"], {
      "^@packages/api/(.*)$": "<rootDir>/packages/api/$1",
    }),
  ],
};
