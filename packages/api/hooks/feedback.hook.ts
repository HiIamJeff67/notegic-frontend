import type { SubmitFeedbackReportRequest } from "@api/interfaces/feedback.interface";
import { mutationFnSubmitFeedbackReport } from "@api/invokers/feedback.invoker";
import { useMutation } from "@tanstack/react-query";

export const useSubmitFeedbackReport = (
  func: Parameters<typeof mutationFnSubmitFeedbackReport>[1]
) =>
  useMutation({
    mutationFn: (request: SubmitFeedbackReportRequest) =>
      mutationFnSubmitFeedbackReport(request, func),
  });
