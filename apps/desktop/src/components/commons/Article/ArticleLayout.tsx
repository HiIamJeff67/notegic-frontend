import { cn } from "@packages/lib/classname/cn";
import type { HTMLAttributes, RefObject } from "react";
import { useContext, useEffect, useRef } from "react";
import { useLocalPreferences } from "@packages/hooks/useLocalPreferences";
import { useScreen } from "@packages/hooks/useScreen";
import {
  ArticleDisplayContext,
  type ArticleDisplayMode,
  ArticleDisplayProvider,
  type ArticleHeaderLink,
  ArticleScrollContext,
} from "@/components/commons/Article/ArticleContext";

export const Article = ({
  className,
  scrollRef,
  mode = "scroll",
  initialPageId,
  pageIdFromHash,
  headerLinks = [
    { label: "Home", href: "/" },
    { label: "Website", href: "/document#website" },
  ],
  ...props
}: HTMLAttributes<HTMLElement> & {
  scrollRef?: RefObject<HTMLElement | null>;
  mode?: ArticleDisplayMode;
  initialPageId?: string;
  pageIdFromHash?: (hash: string) => string | undefined;
  headerLinks?: readonly ArticleHeaderLink[];
}) => {
  const { preferences } = useLocalPreferences();
  const existingDisplay = useContext(ArticleDisplayContext);
  const internalArticleRef = useRef<HTMLElement>(null);
  const articleRef = scrollRef ?? internalArticleRef;
  const article = (
    <ArticleScrollContext.Provider value={articleRef}>
      <article
        ref={articleRef}
        className={cn(
          "flex h-full min-h-0 w-full flex-col gap-8 overflow-y-auto px-[var(--article-inline-padding)] lg:flex-row",
          preferences.density === "compact"
            ? "[--article-inline-padding:0.75rem] lg:gap-4"
            : preferences.density === "comfortable"
              ? "[--article-inline-padding:1rem] sm:[--article-inline-padding:1.25rem] lg:[--article-inline-padding:1.5rem] lg:gap-8"
              : "[--article-inline-padding:0.75rem] sm:[--article-inline-padding:1rem] lg:gap-6",
          className
        )}
        {...props}
      />
    </ArticleScrollContext.Provider>
  );

  if (existingDisplay) return article;

  return (
    <ArticleDisplayProvider
      mode={mode}
      initialPageId={initialPageId}
      pageIdFromHash={pageIdFromHash}
      headerLinks={headerLinks}
    >
      {article}
    </ArticleDisplayProvider>
  );
};

export const ArticleContent = ({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLElement>) => {
  const { height: screenHeight } = useScreen();
  const display = useContext(ArticleDisplayContext);
  const articleRef = useContext(ArticleScrollContext);
  const contentRef = useRef<HTMLElement>(null);
  const trailingSpaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const article = articleRef?.current;
    const content = contentRef.current;
    const trailingSpace = trailingSpaceRef.current;

    if (!content || !trailingSpace) return;

    if (!article || display?.mode === "pagination") {
      trailingSpace.style.height = "0px";

      return;
    }

    const resizeObserver = new ResizeObserver(() => updateTrailingSpace());

    const observeSections = () => {
      resizeObserver.disconnect();
      resizeObserver.observe(article);

      for (const child of Array.from(content.children)) {
        if (
          child instanceof HTMLElement &&
          child.matches('section[data-article-level="0"]')
        ) {
          resizeObserver.observe(child);
        }
      }

      updateTrailingSpace();
    };

    const updateTrailingSpace = () => {
      const sections = Array.from(content.children).filter(
        (child): child is HTMLElement =>
          child instanceof HTMLElement &&
          child.matches('section[data-article-level="0"]')
      );

      const lastSection = sections.at(-1);

      if (!lastSection) {
        trailingSpace.style.height = "0px";

        return;
      }

      const bottomPadding = Number.parseFloat(
        getComputedStyle(content).paddingBottom
      );
      const viewportHeight = Math.min(
        article.clientHeight,
        screenHeight > 0 ? screenHeight : article.clientHeight
      );
      const height = Math.max(
        0,
        viewportHeight -
          lastSection.getBoundingClientRect().height -
          (Number.isNaN(bottomPadding) ? 0 : bottomPadding)
      );
      const nextHeight = `${height}px`;

      if (trailingSpace.style.height !== nextHeight) {
        trailingSpace.style.height = nextHeight;
      }
    };

    const mutationObserver = new MutationObserver(observeSections);
    mutationObserver.observe(content, { childList: true, subtree: true });
    window.addEventListener("resize", updateTrailingSpace);
    observeSections();

    return () => {
      mutationObserver.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateTrailingSpace);
    };
  }, [articleRef, display?.mode, screenHeight]);

  return (
    <main
      ref={contentRef}
      className={cn(
        "article-content mx-auto w-full min-w-0 max-w-none flex-1 self-start px-[var(--article-inline-padding,1rem)] pt-4 pb-8 lg:pt-7",
        className
      )}
      {...props}
    >
      {children}
      <div ref={trailingSpaceRef} aria-hidden="true" className="h-0 shrink-0" />
    </main>
  );
};
