import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

const root = process.cwd();
const webSource = resolve(root, "apps/web/src");

test("Web owns its Apollo search hook lifecycle", () => {
  const files = ts.sys.readDirectory(
    webSource,
    [".ts", ".tsx"],
    ["**/*.test.ts", "**/*.test.tsx"],
    ["**/*"]
  );
  const violations = files.flatMap(file =>
    ts
      .preProcessFile(ts.sys.readFile(file) ?? "", true, true)
      .importedFiles.filter(({ fileName }) =>
        /^@packages\/api\/hooks\/graphql\/(?:useSearch|localSearch\.hook|useLocalSearch|LocalSearchProvider)/.test(
          fileName
        )
      )
      .map(({ fileName }) => `${file}: ${fileName}`)
  );

  expect(violations).toEqual([]);
  expect(
    existsSync(resolve(webSource, "api/hooks/graphql/localSearch.hook.ts"))
  ).toBe(true);
});

test("account binding hooks remain Web-only", () => {
  expect(existsSync(resolve(webSource, "api/hooks/userAccount.hook.ts"))).toBe(
    true
  );
  expect(
    existsSync(resolve(root, "packages/api/hooks/userAccount.hook.ts"))
  ).toBe(false);
});

test("Web search hook modules are kept under its API hooks", () => {
  const directory = resolve(webSource, "api/hooks/graphql");
  const searchHooks = readdirSync(directory).filter(name =>
    /^useSearch.*\.ts$/.test(name)
  );

  expect(searchHooks.length).toBeGreaterThan(0);
  expect(
    searchHooks.every(name =>
      readFileSync(resolve(directory, name), "utf8").includes(
        "@apollo/client/react"
      )
    )
  ).toBe(true);
});
