import { useSubmitFeedbackReport } from "@packages/api/hooks/feedback.hook";
import type { SubmitFeedbackReportRequest } from "@packages/api/interfaces/feedback.interface";
import type { FeedbackReportType } from "@packages/api/interfaces/types/feedback.type";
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
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { type FormEvent, useState } from "react";
import { SubmitFeedbackReport } from "@/api/functions/feedback.function";
import { Section } from "@/pages/app/setting/preferences/tabs/PreferenceRows";

export default function FeedbackTab() {
  const { t } = useTranslation();
  const submitMutation = useSubmitFeedbackReport(SubmitFeedbackReport);
  const [type, setType] = useState<FeedbackReportType>("bug");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [pendingRequest, setPendingRequest] =
    useState<SubmitFeedbackReportRequest | null>(null);

  const submitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitMutation.isPending) return;

    const request = pendingRequest ?? {
      header: {
        idempotencyKey: globalThis.crypto.randomUUID(),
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
    };
    setPendingRequest(request);

    try {
      const response = await submitMutation.mutateAsync(request);
      setTitle("");
      setDescription("");
      setPendingRequest(null);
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
    <Section id="feedback">
      <header className="mb-5">
        <h2 className="text-lg font-semibold">
          {t("settingsPage.preferences.feedback.title")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("settingsPage.preferences.feedback.description")}
        </p>
      </header>
      <form noValidate className="space-y-5" onSubmit={submitReport}>
        <div className="space-y-2">
          <Label htmlFor="feedback-type">
            {t("settingsPage.preferences.feedback.type")}
          </Label>
          <Select
            disabled={submitMutation.isPending}
            value={type}
            onValueChange={value => {
              setType(value as FeedbackReportType);
              setPendingRequest(null);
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
            disabled={submitMutation.isPending}
            maxLength={200}
            required
            value={title}
            onChange={event => {
              setTitle(event.target.value);
              setPendingRequest(null);
            }}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="feedback-description">
            {t("settingsPage.preferences.feedback.descriptionLabel")}
          </Label>
          <Textarea
            id="feedback-description"
            disabled={submitMutation.isPending}
            maxLength={10000}
            required
            value={description}
            onChange={event => {
              setDescription(event.target.value);
              setPendingRequest(null);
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
            submitMutation.isPending ||
            title.trim().length === 0 ||
            description.trim().length === 0
          }
        >
          {submitMutation.isPending
            ? t("settingsPage.preferences.feedback.submitting")
            : t("settingsPage.preferences.feedback.submit")}
        </Button>
      </form>
    </Section>
  );
}
