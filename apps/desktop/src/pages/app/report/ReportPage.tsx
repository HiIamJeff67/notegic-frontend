import { useSubmitFeedbackReport } from "@packages/api/hooks/feedback.hook";
import type { FeedbackReportType } from "@packages/api/interfaces/feedback.interface";
import { Button } from "@packages/components/shadcn/button";
import { Input } from "@packages/components/shadcn/input";
import { Label } from "@packages/components/shadcn/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@packages/components/shadcn/select";
import { Textarea } from "@packages/components/shadcn/textarea";
import toast from "@packages/components/toast/toast";
import { usePageTitle } from "@packages/hooks/usePageTitle";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { type FormEvent, useState } from "react";
import { SubmitFeedbackReport } from "../../../api/functions/feedback.function";
import { pageTitle } from "../../../seo/pageTitle";

export default function ReportPage() {
  const { t } = useTranslation();
  const submitReport = useSubmitFeedbackReport(SubmitFeedbackReport);
  const [type, setType] = useState<FeedbackReportType>("bug");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    globalThis.crypto.randomUUID()
  );

  usePageTitle(pageTitle(t("settingsPage.preferences.feedback.title")));

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submitReport.isPending) return;

    try {
      const response = await submitReport.mutateAsync({
        header: {
          idempotencyKey,
          userAgent: navigator.userAgent,
        },
        body: {
          type,
          title: title.trim(),
          description: description.trim(),
          route: window.location.pathname,
          browserContext: {
            locale: navigator.language,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            platform: navigator.platform,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
          },
        },
      });
      setTitle("");
      setDescription("");
      setIdempotencyKey(globalThis.crypto.randomUUID());
      toast.success(
        response.data.replay
          ? t("settingsPage.preferences.feedback.replayed")
          : t("settingsPage.preferences.feedback.submitted")
      );
    } catch (error) {
      toast.error(tError(error, t));
    }
  };

  return (
    <main className="h-full min-h-0 overflow-y-auto bg-canvas px-4 py-8 sm:px-6 lg:px-10">
      <form
        noValidate
        className="mx-auto flex w-full max-w-xl flex-col gap-5"
        onSubmit={event => void send(event)}
      >
        <header>
          <h1 className="text-3xl font-semibold tracking-tight">
            {t("settingsPage.preferences.feedback.title")}
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {t("settingsPage.preferences.feedback.description")}
          </p>
        </header>
        <div className="space-y-2">
          <Label htmlFor="feedback-type">
            {t("settingsPage.preferences.feedback.type")}
          </Label>
          <Select
            disabled={submitReport.isPending}
            value={type}
            onValueChange={value => {
              setType(value as FeedbackReportType);
              setIdempotencyKey(globalThis.crypto.randomUUID());
            }}
          >
            <SelectTrigger id="feedback-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="bug">
                {t("settingsPage.preferences.feedback.types.bug")}
              </SelectItem>
              <SelectItem value="feature_request">
                {t("settingsPage.preferences.feedback.types.featureRequest")}
              </SelectItem>
              <SelectItem value="other">
                {t("settingsPage.preferences.feedback.types.other")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="feedback-title">
            {t("settingsPage.preferences.feedback.titleLabel")}
          </Label>
          <Input
            id="feedback-title"
            disabled={submitReport.isPending}
            maxLength={200}
            required
            value={title}
            onChange={event => {
              setTitle(event.target.value);
              setIdempotencyKey(globalThis.crypto.randomUUID());
            }}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="feedback-description">
            {t("settingsPage.preferences.feedback.descriptionLabel")}
          </Label>
          <Textarea
            id="feedback-description"
            disabled={submitReport.isPending}
            maxLength={10000}
            required
            value={description}
            onChange={event => {
              setDescription(event.target.value);
              setIdempotencyKey(globalThis.crypto.randomUUID());
            }}
            rows={7}
          />
        </div>
        <p className="text-xs leading-5 text-muted-foreground">
          {t("settingsPage.preferences.feedback.privacyNote")}
        </p>
        <Button
          type="submit"
          disabled={
            submitReport.isPending ||
            title.trim().length === 0 ||
            description.trim().length === 0
          }
        >
          {submitReport.isPending
            ? t("settingsPage.preferences.feedback.submitting")
            : t("settingsPage.preferences.feedback.submit")}
        </Button>
      </form>
    </main>
  );
}
