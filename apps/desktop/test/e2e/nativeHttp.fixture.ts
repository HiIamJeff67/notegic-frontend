export const fetch = async (
  input: URL | RequestInfo,
  init?: RequestInit
): Promise<Response> => {
  const upstream = new Request(input, init);
  const body =
    upstream.body === null ? undefined : await upstream.arrayBuffer();

  if (typeof window === "undefined")
    return globalThis.fetch(upstream.url, {
      method: upstream.method,
      headers: upstream.headers,
      credentials: "omit",
      redirect: "error",
      signal: init?.signal,
      body,
    });

  const response = await globalThis.fetch(`${window.location.origin}/request`, {
    method: "POST",
    headers: {
      "X-Notegic-Request": JSON.stringify({
        url: upstream.url,
        method: upstream.method,
        headers: Object.fromEntries(upstream.headers),
      }),
      "Content-Type": "application/octet-stream",
    },
    credentials: "omit",
    signal: init?.signal,
    body,
  });

  if (response.headers.get("X-Notegic-Transport-Error") === "1")
    throw new TypeError("Native HTTP request failed");

  return response;
};
