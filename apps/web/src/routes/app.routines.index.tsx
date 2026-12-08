import { createFileRoute } from "@tanstack/react-router";
import RoutineOverviewerPage from "@/pages/app/routine-overviewer/RoutineOverviewerPage";
import { pageTitle } from "@/seo/pageTitle";

export const Route = createFileRoute("/app/routines/")({
  ssr: false,
  head: () => ({
    meta: [{ title: pageTitle("Routines Overview") }],
  }),
  component: RoutineOverviewerPage,
});
