import { z } from "zod";

const requestSchema = z.object({
  url: z.url(),
  method: z.enum(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]),
  headers: z.record(z.string(), z.string()),
  body: z.instanceof(Uint8Array).optional(),
});

const allowedHeaders = new Set([
  "accept",
  "authorization",
  "content-type",
  "user-agent",
  "idempotency-key",
  "x-turnstile-token",
]);

export const request = async (input: unknown, origins: Set<string>) => {
  const parsed = requestSchema.safeParse(input);

  if (!parsed.success) return undefined;

  const url = new URL(parsed.data.url);

  if (
    !origins.has(url.origin) ||
    url.username !== "" ||
    url.password !== "" ||
    url.hash !== "" ||
    !["https:", "http:"].includes(url.protocol)
  )
    return undefined;

  const headers = new Headers();

  for (const [key, value] of Object.entries(parsed.data.headers)) {
    if (!allowedHeaders.has(key.toLowerCase())) return undefined;

    headers.set(key, value);
  }

  return fetch(url, {
    method: parsed.data.method,
    headers,
    body: parsed.data.body,
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
};
