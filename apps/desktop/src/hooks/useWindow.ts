import { isTauri } from "@tauri-apps/api/core";
import {
  type CloseRequestedEvent,
  getCurrentWindow,
} from "@tauri-apps/api/window";
import type { MouseEvent as ReactMouseEvent } from "react";
import { useCallback } from "react";

const interactiveElements =
  "button, a, input, textarea, select, label, [contenteditable='true'], [role='button'], [role='menuitem'], [role='menuitemcheckbox'], [role='menuitemradio'], [role='separator'], [data-window-drag-disabled]";

export const useWindow = () => {
  const onDragRegionMouseDown = useCallback((event: ReactMouseEvent) => {
    if (event.button !== 0 || !isTauri()) return;
    if (
      event.target instanceof Element &&
      event.target.closest(interactiveElements)
    ) {
      return;
    }

    void getCurrentWindow()
      .startDragging()
      .catch(error =>
        console.error("Failed to start dragging the window.", error)
      );
  }, []);

  const onCloseRequested = useCallback(
    (
      handler: (event: CloseRequestedEvent) => void | Promise<void>
    ): Promise<() => void> | undefined => {
      if (!isTauri()) return undefined;
      return getCurrentWindow().onCloseRequested(handler);
    },
    []
  );

  const close = useCallback(() => {
    if (!isTauri()) return Promise.resolve();
    return getCurrentWindow().destroy();
  }, []);

  return { close, onCloseRequested, onDragRegionMouseDown };
};
