export const getClientRequestHeaders = (
  userAgent?: string,
  turnstileToken?: string | null
) => ({
  csrfToken: "",
  userAgent: userAgent ?? navigator.userAgent,
  ...(turnstileToken ? { turnstileToken } : {}),
});

export const getClientMutationHeaders = (userAgent?: string) => ({
  ...getClientRequestHeaders(userAgent),
  csrfToken: "",
});
