export default {
  preset: "ts-jest",
  testEnvironment: "node",
  watchman: false,
  roots: [
    "<rootDir>/apps/desktop",
    "<rootDir>/apps/web/src",
    "<rootDir>/apps/web/test",
    "<rootDir>/packages",
    "<rootDir>/test",
  ],
  testMatch: [
    "**/__tests__/**/*.[jt]s?(x)",
    "**/*.test.[jt]s?(x)",
    "**/*.spec.[jt]s?(x)",
  ],
  testPathIgnorePatterns: [
    // BlockNote block specifications are production modules, not test suites.
    "<rootDir>/packages/lib/blockpack/specs/",
    "/test/performance/",
    // Playwright suites run through `playwright test`, not Jest.
    "/test/e2e/",
  ],
  transform: {
    "^.+\\.tsx?$": ["ts-jest", { tsconfig: { jsx: "react-jsx" } }],
  },
  moduleNameMapper: {
    // Jest runs CommonJS; use the same parser's published UMD build.
    "^marked$": "<rootDir>/node_modules/marked/lib/marked.umd.js",
    "^@/(.*)$": "<rootDir>/apps/web/src/$1",
    "^@assets/(.*)$": "<rootDir>/apps/web/assets/$1",
    "^@packages/api/(.*)$": "<rootDir>/packages/api/$1",
    "^@packages/components/(.*)$": "<rootDir>/packages/ui/$1",
    "^@packages/hooks/(.*)$": "<rootDir>/packages/hooks/$1",
    "^@packages/i18n$": "<rootDir>/packages/i18n/index.ts",
    "^@packages/i18n/(.*)$": "<rootDir>/packages/i18n/$1",
    "^@packages/lib/(.*)$": "<rootDir>/packages/lib/$1",
    "^@packages/reducers/(.*)$": "<rootDir>/packages/lib/reducers/$1",
    "^@packages/styles/(.*)$": "<rootDir>/packages/ui/styles/$1",
    "^@packages/types/(.*)$": "<rootDir>/packages/lib/types/$1",
  },
};
