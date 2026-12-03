import { existsSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import ts from "typescript";

const root = realpathSync(process.cwd());
const configScopes = [
  {
    file: "apps/web/tsconfig.json",
    sources: [
      "apps/web/src/**/*",
      "apps/web/server/**/*",
      "apps/web/test/**/*",
    ],
    allowed: ["apps/web", "packages"],
  },
  {
    file: "apps/desktop/tsconfig.json",
    sources: ["apps/desktop/src/**/*", "apps/desktop/test/**/*"],
    allowed: ["apps/desktop", "packages"],
  },
  {
    file: "apps/desktop/sidecars/driver/tsconfig.json",
    sources: ["apps/desktop/sidecars/driver/**/*"],
    allowed: ["apps/desktop", "packages"],
  },
  ...["api", "assets", "hooks", "i18n", "lib", "ui"].map(name => ({
    file: `packages/${name}/tsconfig.json`,
    sources: [`packages/${name}/**/*`],
    allowed: ["packages"],
  })),
];

const excluded = [
  "**/node_modules/**",
  "**/.output/**",
  "**/.nitro/**",
  "**/.git/**",
  "**/routeTree.gen.ts",
  "**/graphql/generated/**",
];

const isWithin = (file: string, directory: string) => {
  const path = relative(directory, file);
  return (
    path === "" ||
    (!isAbsolute(path) && path !== ".." && !path.startsWith(`..${sep}`))
  );
};

test("workspace aliases stay inside their app or shared-package boundary", () => {
  const rootConfig = ts.readConfigFile(
    resolve(root, "tsconfig.json"),
    ts.sys.readFile
  );
  expect(rootConfig.error).toBeUndefined();
  expect(rootConfig.config.compilerOptions.paths ?? {}).toEqual({});

  const aliasesByConfig = new Map<
    string,
    { paths: Record<string, string[]>; baseUrl: string }
  >();
  const violations: string[] = [];

  for (const scope of configScopes) {
    const file = resolve(root, scope.file);
    const config = ts.readConfigFile(file, ts.sys.readFile);
    expect(config.error).toBeUndefined();
    const aliases = (config.config.compilerOptions.paths ?? {}) as Record<
      string,
      string[]
    >;
    aliasesByConfig.set(scope.file, {
      paths: aliases,
      baseUrl: config.config.compilerOptions.baseUrl ?? ".",
    });

    for (const [alias, targets] of Object.entries(aliases)) {
      for (const target of targets) {
        const resolved = resolve(
          dirname(file),
          config.config.compilerOptions.baseUrl ?? ".",
          target
        );
        if (
          !scope.allowed.some(directory =>
            isWithin(resolved, resolve(root, directory))
          )
        ) {
          violations.push(`${scope.file} alias ${alias}: ${target}`);
        }
      }
    }
  }

  const sources = ts.sys.readDirectory(
    root,
    [".ts", ".tsx", ".js", ".mjs", ".cjs"],
    excluded,
    configScopes.flatMap(scope => scope.sources)
  );

  for (const file of sources) {
    const relativeFile = relative(root, file);
    const scope = configScopes.find(candidate =>
      candidate.sources.some(pattern => {
        const prefix = pattern.slice(0, pattern.indexOf("**/*"));
        return relativeFile.startsWith(prefix);
      })
    );
    if (!scope) continue;
    const configAliases = aliasesByConfig.get(scope.file);
    const aliases = configAliases?.paths ?? {};
    const source = ts.sys.readFile(file)!;

    for (const imported of ts.preProcessFile(source, true, true)
      .importedFiles) {
      const specifier = imported.fileName.split(/[?#]/)[0];
      if (specifier.startsWith(".") || isAbsolute(specifier)) {
        if (
          relativeFile.startsWith("apps/") ||
          relativeFile.startsWith("packages/")
        ) {
          violations.push(`${relativeFile}: relative import ${specifier}`);
        }
        continue;
      }

      if (
        /^apps\/(?:web|desktop|mobile)(?:\/|$)/.test(specifier) ||
        /^@notegic\/(?:web|desktop|mobile)(?:\/|$)/.test(specifier) ||
        /^test\//.test(specifier) ||
        /^@(?:web|web-test|desktop|desktop-test|driver|repo|widgets)\//.test(
          specifier
        )
      ) {
        violations.push(`${relativeFile}: forbidden app alias ${specifier}`);
        continue;
      }
      if (
        relativeFile.startsWith("packages/") &&
        /^@(?:\/|test\/|sidecar\/)/.test(specifier)
      ) {
        violations.push(`${relativeFile}: app or test alias ${specifier}`);
        continue;
      }

      for (const [alias, targets] of Object.entries(aliases).sort(
        ([left], [right]) => right.length - left.length
      )) {
        const prefix = alias.replace(/\*$/, "");
        const matches = alias.endsWith("*")
          ? specifier.startsWith(prefix)
          : specifier === alias;
        if (!matches) continue;

        const target = resolve(
          dirname(resolve(root, scope.file)),
          configAliases?.baseUrl ?? ".",
          targets[0].replace(
            "*",
            alias.endsWith("*") ? specifier.slice(prefix.length) : ""
          )
        );
        const resolved = ts.resolveModuleName(
          target,
          file,
          { moduleResolution: ts.ModuleResolutionKind.Bundler },
          ts.sys
        ).resolvedModule?.resolvedFileName;
        const actual = realpathSync(
          resolved ?? (existsSync(target) ? target : dirname(target))
        );
        if (
          !scope.allowed.some(directory =>
            isWithin(actual, resolve(root, directory))
          )
        ) {
          violations.push(`${relativeFile}: ${specifier}`);
        }
        break;
      }
    }
  }

  expect(sources.length).toBeGreaterThan(0);
  expect(violations).toEqual([]);
});

test("shared i18n stays independent of React and app hooks", () => {
  const files = ts.sys.readDirectory(
    resolve(root, "packages/i18n"),
    [".ts", ".tsx"],
    ["**/*.test.ts", "**/*.test.tsx"]
  );
  const violations: string[] = [];
  for (const file of files) {
    for (const imported of ts.preProcessFile(ts.sys.readFile(file)!, true, true)
      .importedFiles) {
      if (
        /^(?:react(?:-dom|-i18next)?(?:\/|$)|@\/|@packages\/hooks\/)/.test(
          imported.fileName
        )
      ) {
        violations.push(`${relative(root, file)}: ${imported.fileName}`);
      }
    }
  }
  expect(files.length).toBeGreaterThan(0);
  expect(violations).toEqual([]);
});
