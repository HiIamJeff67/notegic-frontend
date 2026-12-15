import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const sourceRoot = path.resolve(__dirname, "../../src");

const sourceFiles = (directory: string): string[] =>
  readdirSync(directory).flatMap(entry => {
    const file = path.join(directory, entry);
    if (statSync(file).isDirectory()) return sourceFiles(file);
    if (file.endsWith(".test.ts") || file.endsWith(".test.tsx")) return [];
    return file.endsWith(".ts") || file.endsWith(".tsx") ? [file] : [];
  });

describe("desktop shell boundary", () => {
  it("does not boot the web server runtime", () => {
    const violations = sourceFiles(sourceRoot).flatMap(file => {
      const source = readFileSync(file, "utf8");
      const markers = [
        "@tanstack/react-start",
        "nitro",
        "sqlocal",
        "apps/web/src/api/functions",
      ];
      return markers
        .filter(marker => source.includes(marker))
        .map(marker => `${path.relative(sourceRoot, file)}: ${marker}`);
    });

    expect(violations).toEqual([]);
  });

  it("does not mount the web page tree", () => {
    const routerSource = readFileSync(
      path.join(sourceRoot, "router.tsx"),
      "utf8"
    );
    expect(routerSource).not.toContain("@web/pages");
    expect(routerSource).not.toContain("@web/providers");
    const config = readFileSync(
      path.resolve(__dirname, "../../tsconfig.json"),
      "utf8"
    );
    const vite = readFileSync(
      path.resolve(__dirname, "../../vite.config.ts"),
      "utf8"
    );
    expect(config).not.toContain("../web/src");
    expect(vite).not.toContain("../web/src");
    expect(vite).not.toContain("../web/assets");
    const paths = JSON.parse(config).compilerOptions.paths;
    expect(paths["@/*"]).toEqual(["./src/*"]);
    expect(paths["@test/*"]).toEqual(["./test/*"]);
    expect(paths["@sidecar/*"]).toEqual(["./sidecars/driver/*"]);
    expect(paths).not.toHaveProperty("@web/*");
    expect(paths).not.toHaveProperty("@web-test/*");
    expect(paths).not.toHaveProperty("@desktop/*");
    expect(paths).not.toHaveProperty("@repo/*");
    expect(paths["@assets/*"]).toEqual(["../../packages/assets/*"]);
    expect(vite).toContain("tsconfigPaths: true");
    expect(vite).toContain('"@packages/styles"');
    expect(vite).not.toContain("../web/src");
    const escapingImports = sourceFiles(sourceRoot).flatMap(file => {
      const source = readFileSync(file, "utf8");
      return [...source.matchAll(/["'](@\/[^"']+)["']/g)].flatMap(match => {
        const target = path.resolve(sourceRoot, match[1].slice(2));
        return target.startsWith(`${sourceRoot}${path.sep}`)
          ? []
          : [path.relative(sourceRoot, file)];
      });
    });
    expect(escapingImports).toEqual([]);
    expect(routerSource).not.toContain("LoginPage");
    expect(routerSource).not.toContain("pages/home/HomePage");
  });
});
