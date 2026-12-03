import { request as requestRemote } from "@/api/functions/helpers/request";
import type {
  SubmitFeedbackReportRequest,
  SubmitFeedbackReportResponse,
} from "@packages/api/interfaces/feedback.interface";
import { APIURLPathDictionary, CurrentAPIBaseURL } from "@packages/lib/url/api";
import { getAccessToken } from "@/api/tokens/accessToken";

export const SubmitFeedbackReport = async (
  request: SubmitFeedbackReportRequest
): Promise<SubmitFeedbackReportResponse> => {
  const response = await requestRemote(
    `${APIURLPathDictionary.origin()}/${CurrentAPIBaseURL}/${APIURLPathDictionary.feedback.submitReport}`,
    {
      method: "POST",
      headers: {
        ...(getAccessToken()
          ? { Authorization: `Bearer ${getAccessToken()}` }
          : {}),
        "Content-Type": "application/json",
        "Idempotency-Key": request.header.idempotencyKey,
        "User-Agent":
          request.header.userAgent ??
          (typeof navigator !== "undefined" ? navigator.userAgent : "unknown"),
      },
      body: JSON.stringify(request.body),
      credentials: "omit",
    }
  );

  return (await response.json()) as SubmitFeedbackReportResponse;
};
