import {
  SubmitFeedbackReportRequestSchema,
  type SubmitFeedbackReportResponse,
  SubmitFeedbackReportResponseSchema,
} from "@packages/api/interfaces/feedback.interface";
import { APIURLPathDictionary, CurrentAPIBaseURL } from "@packages/lib/url/api";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/start-server-core/request-response";
import { forwardUpstreamSetCookies } from "@/api/functions/helpers/cookie";
import { format } from "@/api/functions/helpers/format";

const SubmitFeedbackReportRpc = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    SubmitFeedbackReportRequestSchema.parse(data)
  )
  .handler(async ({ data: request }): Promise<SubmitFeedbackReportResponse> => {
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.feedback.submitReport}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": request.header.idempotencyKey,
          "User-Agent":
            request.header.userAgent ??
            getRequestHeader("User-Agent") ??
            "unknown",
          "X-CSRF-Token":
            getRequestHeader("X-CSRF-Token") ?? request.header?.csrfToken ?? "",
          ...(getRequestHeader("cookie")
            ? { Cookie: getRequestHeader("cookie") }
            : {}),
        },
        body: JSON.stringify(request.body),
        credentials: "include",
      }
    );

    forwardUpstreamSetCookies(response);
    const formattedResponse = (await format(
      response
    )) as SubmitFeedbackReportResponse;

    if (formattedResponse.success !== true) {
      throw new Error("error.encounterUnknownError");
    }

    return SubmitFeedbackReportResponseSchema.parse(formattedResponse);
  });

export const SubmitFeedbackReport = (request: unknown) =>
  SubmitFeedbackReportRpc({ data: request });
