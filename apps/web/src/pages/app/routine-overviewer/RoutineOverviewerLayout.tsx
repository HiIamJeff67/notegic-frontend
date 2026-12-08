import LoadingCover from "@packages/components/covers/LoadingCover/LoadingCover";
import React, { Suspense } from "react";

const RoutineOverviewerLayout = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  return <Suspense fallback={<LoadingCover />}>{children}</Suspense>;
};

export default RoutineOverviewerLayout;
