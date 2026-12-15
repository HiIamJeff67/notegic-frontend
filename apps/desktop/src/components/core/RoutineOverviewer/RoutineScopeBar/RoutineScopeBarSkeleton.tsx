import { Skeleton } from "@packages/components/shadcn/skeleton";

const RoutineScopeBarSkeleton = () => (
  <div className="flex h-(--density-bar-height) w-full items-center justify-between gap-1 p-1">
    <Skeleton className="size-(--density-bar-control-size) rounded-sm" />
    <div className="flex shrink-0 items-center gap-1">
      <Skeleton className="h-(--density-bar-control-size) w-36 rounded-sm" />
      <Skeleton className="h-(--density-bar-control-size) w-40 rounded-sm" />
    </div>
  </div>
);

export default RoutineScopeBarSkeleton;
