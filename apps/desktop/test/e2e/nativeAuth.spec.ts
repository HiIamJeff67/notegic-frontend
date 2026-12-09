import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APIURLPathDictionary } from "@lib/url/api";
import { WebURLPathDictionary } from "@lib/url/web";
import { expect, test } from "@playwright/test";
import { createServer } from "vite";

const desktopRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const desktopUserAgent = "NotegicDesktop/0.1";
let apiBaseURL: string;

const token = () => randomBytes(32).toString("base64url");

const postNative = (path: string, body: unknown) =>
  fetch(`${apiBaseURL}/${path}`, {
    method: "POST",
    credentials: "omit",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "User-Agent": desktopUserAgent,
    },
    body: JSON.stringify(body),
  });

// The API origin comes from the Desktop production env, which only Vite loads.
test.beforeAll(async () => {
  const vite = await createServer({
    root: desktopRoot,
    configFile: path.join(desktopRoot, "vite.config.ts"),
    mode: "production",
    envDir: desktopRoot,
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "error",
  });
  try {
    const api = (await vite.ssrLoadModule(
      "@lib/url/api"
    )) as typeof import("@lib/url/api");
    apiBaseURL = api.APIURLPathDictionary.base();
  } finally {
    await vite.close();
  }
});

test("production authorize page is the desktop sign-in page", async () => {
  for (const url of [
    WebURLPathDictionary.nativeLogin(),
    WebURLPathDictionary.nativeRegister(),
  ]) {
    const response = await fetch(url, { credentials: "omit" });
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(html).toContain("<html");
    expect(html).not.toContain("Invalid URL string");
    expect(html).not.toContain("VITE_APPLICATION_VERSION");
  }
});

test("production native authorization rejects an empty request and accepts a desktop challenge", async () => {
  const refused = await postNative(
    APIURLPathDictionary.auth.nativeRequests,
    {}
  );
  const refusedBody = (await refused.json()) as {
    success: boolean;
    exception: { reason: string } | null;
  };
  expect(refused.status).toBe(400);
  expect(refusedBody.success).toBe(false);
  expect(refusedBody.exception?.reason).toBe("InvalidDto");
  expect(refused.headers.get("set-cookie")).toBeNull();

  const prepared = await postNative(APIURLPathDictionary.auth.nativeRequests, {
    clientId: "notegic-desktop",
    codeChallenge: token(),
    state: token(),
  });
  const preparedBody = (await prepared.json()) as {
    success: boolean;
    data: { requestId: string; expiresIn: number } | null;
  };
  expect(prepared.status).toBe(200);
  expect(preparedBody.success).toBe(true);
  expect(preparedBody.data?.requestId).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(preparedBody.data?.expiresIn).toBe(900);
  expect(prepared.headers.get("set-cookie")).toBeNull();

  const unauthorized = await postNative(
    APIURLPathDictionary.auth.nativeAuthorize,
    {
      requestId: preparedBody.data?.requestId,
    }
  );
  const unauthorizedBody = (await unauthorized.json()) as {
    success: boolean;
  };
  expect(unauthorized.status).toBe(401);
  expect(unauthorizedBody.success).toBe(false);
  expect(unauthorized.headers.get("set-cookie")).toBeNull();
});
