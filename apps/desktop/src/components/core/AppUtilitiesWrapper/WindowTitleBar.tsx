import type { ReactNode } from "react";

// One inset for the overlay title row and the native traffic lights.
// The gap after the traffic lights is the same edge gap as between those buttons.
// `trafficLightPosition` in tauri.conf.json uses `windowTrafficLightPosition`.
export const windowTitleBarPadding = 12;
export const windowTitleBarControlSize = 20;
export const windowTrafficLightSize = 12;
export const windowTrafficLightPitch = 23;
export const windowTrafficLightGap =
  windowTrafficLightPitch - windowTrafficLightSize;
export const windowTrafficLightCluster =
  windowTrafficLightSize + 2 * windowTrafficLightPitch;
export const windowTitleBarHeight =
  windowTitleBarPadding * 2 + windowTitleBarControlSize;
export const windowTrafficLightPosition = {
  x: windowTitleBarPadding,
  y: windowTitleBarPadding + windowTitleBarControlSize / 2 + 2,
};

export const WindowTitleBar = ({
  children,
  zoomFactor,
}: {
  children: ReactNode;
  zoomFactor: number;
}) => {
  return (
    <header
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex items-center"
      style={{
        height: windowTitleBarHeight,
        padding: windowTitleBarPadding,
        gap: windowTrafficLightGap,
        zoom: 1 / zoomFactor,
      }}
    >
      <div
        aria-hidden
        className="shrink-0"
        style={{ width: windowTrafficLightCluster }}
      />
      <div
        className="pointer-events-auto flex items-center"
        style={{ gap: windowTrafficLightGap }}
      >
        {children}
      </div>
      <div
        data-tauri-drag-region
        className="pointer-events-auto h-full min-w-0 flex-1"
      />
    </header>
  );
};
