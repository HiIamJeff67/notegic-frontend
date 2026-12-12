import path from "node:path";
import {
  type Browser,
  expect as browserExpect,
  chromium,
  type Page,
} from "@playwright/test";
import { build } from "esbuild";

const fixture = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { getQueryClient } from '@packages/api/queryClient';
import { useDesktopSession } from '@/hooks/useDesktopSession';
import { LocalDataCleanupProvider } from '@packages/hooks/providers/LocalDataCleanupProvider';
import { DesktopSessionProvider } from '@/providers/DesktopSessionProvider';
import { getAccessToken } from '@/api/tokens/accessToken';
const query = getQueryClient();
const session = (publicId, signedIn=true) => ({publicId,signedIn,accessToken:'access-fixture',name:publicId,displayName:publicId,email:'fixture@example.invalid'});
window.emit = (id, signedIn=true) => window.listeners['native-session']({payload:session(id,signedIn)});
window.finish = id => window.finishInitial(session(id));
window.finishOffline = id => window.finishInitial({...session(id,false),offline:true,accessToken:''});
window.putCache = () => query.setQueryData(['private'], 'cached-owner-data');
window.snapshot = () => ({cache:query.getQueryData(['private'])??null,hasToken:getAccessToken().length>0});
function Probe(){const current=useDesktopSession();window.isOffline=()=>current.offline;return <output id="account">{current.account?.publicId??'signed-out'}</output>}
createRoot(document.getElementById('root')).render(<LocalDataCleanupProvider cleanedAt={undefined}><DesktopSessionProvider><Probe/></DesktopSessionProvider></LocalDataCleanupProvider>);
`;

describe("desktop session lifecycle in Chromium", () => {
  let browser: Browser;
  let page: Page;
  let script: string;
  beforeAll(async () => {
    const result = await build({
      stdin: { contents: fixture, resolveDir: __dirname, loader: "tsx" },
      bundle: true,
      write: false,
      platform: "browser",
      jsx: "automatic",
      tsconfig: path.resolve("apps/desktop/tsconfig.json"),
      define: { "process.env.NODE_ENV": '"development"' },
      plugins: [
        {
          name: "native-session-fixtures",
          setup(builder) {
            builder.onResolve({ filter: /nativeAuth.invocation$/ }, () => ({
              path: "auth",
              namespace: "native",
            }));
            builder.onResolve({ filter: /sidecar.invocation$/ }, () => ({
              path: "sidecar",
              namespace: "native",
            }));
            builder.onResolve({ filter: /^@\/api\/local\/recovery$/ }, () => ({
              path: "recovery",
              namespace: "native",
            }));
            builder.onResolve({ filter: /^@tauri-apps\/api\/event$/ }, () => ({
              path: "events",
              namespace: "native",
            }));
            builder.onResolve(
              { filter: /^@packages\/components\/toast\/toast$/ },
              () => ({ path: "toast", namespace: "native" })
            );
            builder.onResolve(
              { filter: /^@packages\/hooks\/useTranslation$/ },
              () => ({ path: "translation", namespace: "native" })
            );
            builder.onLoad({ filter: /.*/, namespace: "native" }, args => ({
              loader: "js",
              contents:
                args.path === "toast"
                  ? "export default {error:message=>{window.lastError=message}};"
                  : args.path === "translation"
                    ? "const t=key=>key; export const useTranslation=()=>({t});"
                    : args.path === "auth"
                      ? "export const readNativeSession=()=>new Promise(resolve=>window.finishInitial=resolve);"
                      : args.path === "sidecar"
                        ? "export const sidecarSession=async()=>({port:12345,token:'fixture'});"
                        : args.path === "recovery"
                          ? "export const localDBRecovery={};"
                          : "export const listen=async(name,listener)=>{window.listeners??={};window.listeners[name]=listener;return ()=>delete window.listeners[name]};",
            }));
          },
        },
      ],
    });
    script = result.outputFiles[0].text;
    browser = await chromium.launch({
      channel: process.env.PLAYWRIGHT_CHANNEL,
    });
  }, 30_000);
  beforeEach(async () => {
    page = await browser.newPage();
    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({ content: script });
    await browserExpect
      .poll(() => page.evaluate("typeof window.finishInitial"))
      .toBe("function");
  });
  afterEach(async () => {
    await page.close();
  });
  afterAll(async () => {
    await browser?.close();
  });

  it("opens the native offline identity without a token and restores it on reconnect", async () => {
    await page.evaluate("window.finishOffline('owner-a')");
    await browserExpect(page.locator("#account")).toHaveText("owner-a");
    expect(await page.evaluate("window.isOffline()")).toBe(true);
    expect(await page.evaluate("window.snapshot().hasToken")).toBe(false);
    await page.evaluate(
      "window.dispatchEvent(new Event('online'));window.finish('owner-a')"
    );
    await browserExpect
      .poll(() => page.evaluate("window.isOffline()"))
      .toBe(false);
    expect(await page.evaluate("window.snapshot().hasToken")).toBe(true);
  });

  it("shows a callback failure instead of silently staying signed out", async () => {
    await page.evaluate(
      "window.listeners['native-auth-error']({payload:'Desktop sign-in state does not match'})"
    );
    expect(await page.evaluate("window.lastError")).toBe(
      "Desktop sign-in state does not match"
    );
    await browserExpect(page.locator("#account")).toHaveText("signed-out");
  });

  it("keeps a newer native event when the initial session read finishes late", async () => {
    await page.evaluate("window.emit('owner-a')");
    await browserExpect(page.locator("#account")).toHaveText("owner-a");
    await page.evaluate("window.finish('stale-owner')");
    await browserExpect(page.locator("#account")).toHaveText("owner-a");
  });

  it("clears private queries on account changes and clears the token on native logout", async () => {
    await page.evaluate("window.finish('owner-a')");
    await browserExpect(page.locator("#account")).toHaveText("owner-a");
    await page.evaluate("window.putCache();window.emit('owner-a')");
    expect(await page.evaluate("window.snapshot().cache")).toBe(
      "cached-owner-data"
    );
    await page.evaluate("window.emit('owner-b')");
    await browserExpect(page.locator("#account")).toHaveText("owner-b");
    expect(await page.evaluate("window.snapshot().cache")).toBeNull();
    await page.evaluate("window.putCache();window.emit('',false)");
    await browserExpect(page.locator("#account")).toHaveText("signed-out");
    expect(await page.evaluate("window.snapshot()")).toEqual({
      cache: null,
      hasToken: false,
    });
  });
});
