import { useDebounceCallback } from "@packages/hooks/useDebounce";
import { clamp } from "@packages/lib/math/clamp";
import {
  LocalStorage,
  LocalStorageKey,
} from "@packages/lib/storage/localStorage";
import type { CSSProperties, MouseEvent as ReactMouseEvent } from "react";
import { useCallback, useEffect, useState } from "react";

const sidebarWidthMin = 255;
const sidebarWidthMax = 512;
const sidebarWidthDefault = 256;

export const useDesktopSidebarWidth = () => {
  const [width, setWidth] = useState(sidebarWidthDefault);
  const [dragging, setDragging] = useState(false);

  const writeWidth = useDebounceCallback((next: number) => {
    LocalStorage.setItem(LocalStorageKey.sidebarWidth, String(next));
  }, 300);

  useEffect(() => {
    const saved = LocalStorage.getItemByKey(LocalStorageKey.sidebarWidth);

    if (saved === null) return;

    const parsed = Number(saved);

    if (!Number.isFinite(parsed)) return;

    setWidth(clamp(parsed, sidebarWidthMin, sidebarWidthMax));
  }, []);

  const persist = useCallback(
    (next: number) => {
      const clamped = clamp(next, sidebarWidthMin, sidebarWidthMax);
      setWidth(clamped);
      writeWidth(clamped);
    },
    [writeWidth]
  );

  const onMouseDown = useCallback(
    (event: ReactMouseEvent) => {
      event.preventDefault();
      setDragging(true);

      const move = (next: MouseEvent) => {
        persist(next.clientX);
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
      };

      const up = () => {
        setDragging(false);
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };

      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
    },
    [persist]
  );

  const onDoubleClick = useCallback(() => {
    persist(sidebarWidthDefault);
  }, [persist]);

  const style = {
    "--sidebar-width": `${width}px`,
  } as CSSProperties;

  return { width, dragging, style, onMouseDown, onDoubleClick };
};
