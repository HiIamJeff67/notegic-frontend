import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

const root = process.cwd();
const webSource = resolve(root, "apps/web/src");
const appsDirectory = resolve(root, "apps");
const desktopWorkspaceHookModules = new Set([
  "@packages/api/hooks/blockPack.hook",
  "@packages/api/hooks/material.hook",
  "@packages/api/hooks/rootShelf.hook",
  "@packages/api/hooks/routine.hook",
  "@packages/api/hooks/routineTag.hook",
  "@packages/api/hooks/routineTask.hook",
  "@packages/api/hooks/routineTaskDependency.hook",
  "@packages/api/hooks/station.hook",
  "@packages/api/hooks/subShelf.hook",
  "@packages/api/hooks/user.hook",
]);
const desktopWorkspaceHookOperations = new Set([
  "@packages/api/hooks/blockPack.hook#useGetMyBlockPackById",
  "@packages/api/hooks/blockPack.hook#useRestoreMyBlockPacksByIds",
  "@packages/api/hooks/blockPack.hook#useCreateBlockPack",
  "@packages/api/hooks/blockPack.hook#useDeleteMyBlockPackById",
  "@packages/api/hooks/blockPack.hook#useUpdateMyBlockPackById",
  "@packages/api/hooks/material.hook#useGetMyMaterialAndItsParentById",
  "@packages/api/hooks/material.hook#useRestoreMyMaterialsByIds",
  "@packages/api/hooks/material.hook#useCreateMyMaterial",
  "@packages/api/hooks/material.hook#useDeleteMyMaterialById",
  "@packages/api/hooks/material.hook#useUpdateMyMaterialById",
  "@packages/api/hooks/rootShelf.hook#useRestoreMyRootShelvesByIds",
  "@packages/api/hooks/rootShelf.hook#useCreateRootShelf",
  "@packages/api/hooks/rootShelf.hook#useDeleteMyRootShelfById",
  "@packages/api/hooks/rootShelf.hook#useUpdateMyRootShelfById",
  "@packages/api/hooks/routine.hook#useCreateRoutineByStationId",
  "@packages/api/hooks/routine.hook#useDeleteMyRoutineById",
  "@packages/api/hooks/routine.hook#useGetMyRoutineById",
  "@packages/api/hooks/routine.hook#useGetMyRoutinesByStationId",
  "@packages/api/hooks/routine.hook#useGetMyRoutinesByTimeRange",
  "@packages/api/hooks/routine.hook#useLinkRoutineItemById",
  "@packages/api/hooks/routine.hook#useLinkRoutineTagById",
  "@packages/api/hooks/routine.hook#useRestoreMyRoutinesByIds",
  "@packages/api/hooks/routine.hook#useUpdateMyRoutineById",
  "@packages/api/hooks/routineTag.hook#useCreateRoutineTag",
  "@packages/api/hooks/routineTag.hook#useGetMyRoutineTagById",
  "@packages/api/hooks/routineTag.hook#useHardDeleteMyRoutineTagById",
  "@packages/api/hooks/routineTag.hook#useUpdateMyRoutineTagById",
  "@packages/api/hooks/routineTask.hook#useCreateRoutineTaskByRoutineId",
  "@packages/api/hooks/routineTask.hook#useGetMyRoutineTaskById",
  "@packages/api/hooks/routineTask.hook#useGetMyRoutineTasksByRoutineId",
  "@packages/api/hooks/routineTask.hook#useHardDeleteMyRoutineTaskById",
  "@packages/api/hooks/routineTask.hook#useUpdateMyRoutineTaskById",
  "@packages/api/hooks/routineTaskDependency.hook#useGetRoutineTaskDependenciesByRoutineId",
  "@packages/api/hooks/routineTaskDependency.hook#useUpdateRoutineTaskGraphByRoutineId",
  "@packages/api/hooks/station.hook#useCreateStation",
  "@packages/api/hooks/station.hook#useDeleteMyStationById",
  "@packages/api/hooks/station.hook#useGetMyStationById",
  "@packages/api/hooks/station.hook#useRestoreMyStationsByIds",
  "@packages/api/hooks/station.hook#useUpdateMyStationById",
  "@packages/api/hooks/subShelf.hook#useCreateSubShelfByRootShelfId",
  "@packages/api/hooks/subShelf.hook#useDeleteMySubShelfById",
  "@packages/api/hooks/subShelf.hook#useRestoreMySubShelvesByIds",
  "@packages/api/hooks/subShelf.hook#useUpdateMySubShelfById",
  "@packages/api/hooks/user.hook#useGetMe",
]);
const desktopRemoteHookOperations = new Set([
  "@packages/api/hooks/blockPack.hook#useHardDeleteMyBlockPacksByIds",
  "@packages/api/hooks/feedback.hook#useSubmitFeedbackReport",
  "@packages/api/hooks/material.hook#useHardDeleteMyMaterialsByIds",
  "@packages/api/hooks/rootShelf.hook#useDeleteRootShelfPermissions",
  "@packages/api/hooks/rootShelf.hook#useHardDeleteMyRootShelvesByIds",
  "@packages/api/hooks/rootShelf.hook#useUpsertRootShelfPermission",
  "@packages/api/hooks/routine.hook#useHardDeleteMyRoutinesByIds",
  "@packages/api/hooks/station.hook#useHardDeleteMyStationsByIds",
  "@packages/api/hooks/subShelf.hook#useHardDeleteMySubShelvesByIds",
  "@packages/api/hooks/user.hook#useUpdateMe",
]);
const desktopSynchronizationOperations = new Set([
  "@packages/hooks/providers/TransactionSynchronizerProvider/ShelfContentSyncLogic#refreshMyBlockPackById",
  "@packages/hooks/providers/TransactionSynchronizerProvider/ShelfContentSyncLogic#refreshMyMaterialAndItsParentById",
  "@packages/hooks/providers/TransactionSynchronizerProvider/RoutineSyncLogic#refreshMyRoutineById",
  "@packages/hooks/providers/TransactionSynchronizerProvider/RoutineTagSyncLogic#refreshMyRoutineTagById",
  "@packages/hooks/providers/TransactionSynchronizerProvider/RoutineTaskSyncLogic#refreshMyRoutineTaskById",
  "@packages/hooks/providers/TransactionSynchronizerProvider/RoutineTaskSyncLogic#refreshMyRoutineTasksByRoutineId",
  "@packages/hooks/providers/TransactionSynchronizerProvider/RoutineTaskSyncLogic#refreshMyRoutineTaskDependenciesByRoutineId",
  "@packages/hooks/providers/TransactionSynchronizerProvider/StationSyncLogic#refreshMyStationById",
]);
const desktopLocalGraphQLSearchHooks = new Set([
  "useSearchBlockPacks",
  "useSearchItems",
  "useSearchMaterials",
  "useSearchRoutineTags",
  "useSearchRoutineTasks",
  "useSearchRoutines",
  "useSearchShelves",
  "useSearchStations",
  "useSearchSubShelves",
]);
const desktopRemoteGraphQLSearchHooks = new Set([
  "useSearchRoutineRecords",
  "useSearchRoutineTaskRecords",
]);

test("Desktop is the only app that imports its workspace API hooks", () => {
  const files = ts.sys.readDirectory(
    appsDirectory,
    [".ts", ".tsx"],
    ["**/*.test.ts", "**/*.test.tsx"],
    ["**/*"]
  );
  const violations = files.flatMap(file => {
    if (file.startsWith(resolve(root, "apps/desktop"))) return [];

    return ts
      .preProcessFile(ts.sys.readFile(file) ?? "", true, true)
      .importedFiles.filter(({ fileName }) =>
        desktopWorkspaceHookModules.has(fileName)
      )
      .map(({ fileName }) => `${file}: ${fileName}`);
  });

  expect(violations).toEqual([]);
});

test("shared hooks do not import Desktop workspace API hooks", () => {
  const files = ts.sys.readDirectory(
    resolve(root, "packages/hooks"),
    [".ts", ".tsx"],
    undefined,
    ["**/*"]
  );
  const violations = files.flatMap(file =>
    ts
      .preProcessFile(ts.sys.readFile(file) ?? "", true, true)
      .importedFiles.filter(({ fileName }) =>
        desktopWorkspaceHookModules.has(fileName)
      )
      .map(({ fileName }) => `${file}: ${fileName}`)
  );

  expect(violations).toEqual([]);
});

test("shared UI does not import Desktop workspace API hooks", () => {
  const files = ts.sys.readDirectory(
    resolve(root, "packages/ui"),
    [".ts", ".tsx"],
    undefined,
    ["**/*"]
  );
  const violations = files.flatMap(file =>
    ts
      .preProcessFile(ts.sys.readFile(file) ?? "", true, true)
      .importedFiles.filter(({ fileName }) => /^@api\/hooks\//.test(fileName))
      .map(({ fileName }) => `${file}: ${fileName}`)
  );

  expect(violations).toEqual([]);
});

test("Desktop classifies every imported TanStack API hook operation", () => {
  const files = ts.sys.readDirectory(
    resolve(root, "apps/desktop/src"),
    [".ts", ".tsx"],
    undefined,
    ["**/*"]
  );
  const importedOperations = new Set(
    files.flatMap(file => {
      const source = ts.createSourceFile(
        file,
        ts.sys.readFile(file) ?? "",
        ts.ScriptTarget.Latest,
        true
      );

      return source.statements.flatMap(statement => {
        if (
          !ts.isImportDeclaration(statement) ||
          !ts.isStringLiteral(statement.moduleSpecifier) ||
          !/^@packages\/api\/hooks\/(?!graphql\/)/.test(
            statement.moduleSpecifier.text
          ) ||
          !statement.importClause?.namedBindings ||
          !ts.isNamedImports(statement.importClause.namedBindings)
        )
          return [];

        const specifier = statement.moduleSpecifier.text;
        return statement.importClause.namedBindings.elements
          .filter(({ name }) =>
            /^(?:use[A-Z]|refreshMy[A-Z]|refreshLoggedIn[A-Z])/.test(name.text)
          )
          .map(({ name }) => `${specifier}#${name.text}`);
      });
    })
  );
  const classifiedOperations = new Set([
    ...desktopWorkspaceHookOperations,
    ...desktopRemoteHookOperations,
  ]);

  expect(
    [...importedOperations].filter(name => !classifiedOperations.has(name))
  ).toEqual([]);
  expect([...importedOperations].sort()).toEqual(
    [...classifiedOperations].sort()
  );
});

test("every Desktop local-first API operation has direct test coverage", () => {
  const testFiles = ts.sys
    .readDirectory(
      resolve(root, "packages/api/hooks"),
      [".ts", ".tsx"],
      undefined,
      ["**/*.test.ts", "**/*.test.tsx"]
    )
    .concat(
      ts.sys.readDirectory(
        resolve(root, "test/integration"),
        [".ts", ".tsx"],
        undefined,
        ["**/*.test.ts", "**/*.test.tsx"]
      )
    );
  const testedOperations = new Set<string>();

  for (const file of testFiles) {
    const source = ts.createSourceFile(
      file,
      ts.sys.readFile(file) ?? "",
      ts.ScriptTarget.Latest,
      true
    );
    const recordCalls = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression))
        testedOperations.add(node.expression.text);
      ts.forEachChild(node, recordCalls);
    };
    recordCalls(source);
  }

  const missing = [
    ...desktopWorkspaceHookOperations,
    ...desktopSynchronizationOperations,
  ].filter(operation => {
    const [, name] = operation.split("#");
    return !testedOperations.has(name);
  });

  expect(missing).toEqual([]);
});

test("Desktop GraphQL searches classify SQLite-backed and server-owned hooks", () => {
  const files = ts.sys.readDirectory(
    resolve(root, "apps/desktop/src"),
    [".ts", ".tsx"],
    undefined,
    ["**/*"]
  );
  const importedHooks = new Set(
    files.flatMap(file =>
      ts
        .preProcessFile(ts.sys.readFile(file) ?? "", true, true)
        .importedFiles.flatMap(({ fileName }) => {
          const match = fileName.match(
            /^@packages\/api\/hooks\/graphql\/(useSearch\w+)$/
          );
          return match ? [match[1]] : [];
        })
    )
  );
  const classifiedHooks = new Set([
    ...desktopLocalGraphQLSearchHooks,
    ...desktopRemoteGraphQLSearchHooks,
  ]);

  expect([...importedHooks].filter(name => !classifiedHooks.has(name))).toEqual(
    []
  );
  expect(
    [...importedHooks]
      .filter(name => desktopLocalGraphQLSearchHooks.has(name))
      .sort()
  ).toEqual([...desktopLocalGraphQLSearchHooks].sort());
  expect(
    [...importedHooks]
      .filter(name => desktopRemoteGraphQLSearchHooks.has(name))
      .sort()
  ).toEqual([...desktopRemoteGraphQLSearchHooks].sort());
});

test("all Desktop GraphQL search hooks have wrapper policy tests", () => {
  const missing = [
    ...desktopLocalGraphQLSearchHooks,
    ...desktopRemoteGraphQLSearchHooks,
  ].filter(name =>
    [".test.ts", ".test.tsx"].every(
      extension =>
        !existsSync(
          resolve(root, `packages/api/hooks/graphql/${name}${extension}`)
        )
    )
  );

  expect(missing).toEqual([]);
});

test("Desktop workspace hooks do not use per-domain simulators or synchronizers", () => {
  const domains = [
    "blockPack",
    "material",
    "rootShelf",
    "routine",
    "routineTag",
    "routineTask",
    "routineTaskDependency",
    "station",
    "subShelf",
  ];
  const legacyFiles = domains.flatMap(domain => [
    resolve(
      root,
      `apps/desktop/src/api/local/simulators/${domain}.simulator.ts`
    ),
    resolve(
      root,
      `apps/desktop/src/api/local/synchronizers/${domain}.synchronizer.ts`
    ),
  ]);

  expect(legacyFiles.filter(existsSync)).toEqual([]);

  const graphqlAdapters = ts.sys.readDirectory(
    resolve(root, "packages/api/hooks/graphql/adapters"),
    [".ts", ".tsx"],
    undefined,
    ["**/*"]
  );
  const legacySearchSimulationExports = graphqlAdapters.flatMap(file => {
    const source = readFileSync(file, "utf8");
    return /\bsimulateSearch[A-Z]\w*\b/.test(source) ? [file] : [];
  });

  expect(legacySearchSimulationExports).toEqual([]);
});

test("Desktop API hook exports and tests use feature operation names", () => {
  const files = [
    ...ts.sys.readDirectory(
      resolve(root, "packages/api/hooks"),
      [".ts", ".tsx"],
      undefined,
      ["**/*"]
    ),
    ...ts.sys.readDirectory(
      resolve(root, "apps/desktop/src"),
      [".ts", ".tsx"],
      undefined,
      ["**/*"]
    ),
    ...ts.sys.readDirectory(
      resolve(root, "apps/desktop/test"),
      [".ts", ".tsx"],
      undefined,
      ["**/*"]
    ),
  ];
  const violations = files.flatMap(file => {
    const source = readFileSync(file, "utf8");
    const names = source.match(/\buse[A-Z]\w*LocalFirst\b/g);
    return names ? names.map(name => `${file}: ${name}`) : [];
  });
  const localHookFiles = files.filter(file =>
    /\.local\.hook(?:\.test)?\.tsx?$/.test(file)
  );

  expect({ violations, localHookFiles }).toEqual({
    violations: [],
    localHookFiles: [],
  });
});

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
