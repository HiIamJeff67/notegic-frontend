import notegicLogo from "@assets/logo/desktop/transparent-background.svg";
import { Button } from "@packages/components/shadcn/button";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@packages/components/shadcn/hover-card";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarSeparator,
} from "@packages/components/shadcn/sidebar";
import { cn } from "@packages/lib/classname/cn";
import { BookOpenIcon, CircleHelpIcon, MailIcon } from "lucide-react";
import type { ComponentType, ReactNode, RefObject } from "react";
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { useAppRouterActions } from "@/hooks/useAppRouter";
import { useLocalPreferences } from "@packages/hooks/useLocalPreferences";
import { useTranslation } from "@packages/hooks/useTranslation";
import "@/styles/article.css";
import ArticleCommand from "@/components/commons/Article/ArticleCommand";
import {
  ArticleDisplayContext,
  ArticleScrollContext,
} from "@/components/commons/Article/ArticleContext";
import { ArticleInlineText } from "@/components/commons/Article/ArticleInlineText";

export type ArticleNavigationItem = {
  id: string;
  title: string;
  description: string;
  weight?: 1 | 2 | 3 | 4 | 5;
  icon?: ComponentType<{ className?: string; size?: number }>;
  children?: ArticleNavigationItem[];
  badge?: ReactNode;
  command?: {
    layout?: "group" | "flat";
    separator?: boolean;
  };
};

type ArticleNavigationProps = {
  items: ArticleNavigationItem[];
  className?: string;
  onNavigate?: (item: ArticleNavigationItem) => void;
  scrollContainerRef?: RefObject<HTMLElement | null>;
};

const hasActiveItem = (
  item: ArticleNavigationItem,
  activeId: string | undefined | null
): boolean =>
  item.id === activeId ||
  Boolean(item.children?.some(child => hasActiveItem(child, activeId)));

const useArticleNavigation = (
  items: ArticleNavigationItem[],
  onNavigate?: (item: ArticleNavigationItem) => void,
  scrollContainerRef?: RefObject<HTMLElement | null>
) => {
  const [activeId, setActiveId] = useState<string | undefined>();
  const display = useContext(ArticleDisplayContext);
  const contextArticleRef = useContext(ArticleScrollContext);
  const articleRef = scrollContainerRef ?? contextArticleRef;
  const selectedId =
    display?.mode === "pagination" ? display.activeItemId : activeId;

  const itemIds = useMemo(() => {
    const ids: string[] = [];

    const addItemIds = (navigationItems: ArticleNavigationItem[]) => {
      for (const item of navigationItems) {
        ids.push(item.id);

        if (item.children) addItemIds(item.children);
      }
    };

    addItemIds(items);

    return ids;
  }, [items]);

  useEffect(() => {
    if (display?.mode === "pagination") return;

    const articleElement = articleRef?.current;

    if (!articleElement) return;

    let animationFrame: number | undefined;

    const updateActiveItem = () => {
      const articleTop = articleElement.getBoundingClientRect().top;

      const sections = Array.from(
        articleElement.querySelectorAll<HTMLElement>("section[id]")
      ).filter(
        section =>
          itemIds.includes(section.id) && section.getClientRects().length > 0
      );

      const isAtBottom =
        articleElement.scrollTop + articleElement.clientHeight >=
        articleElement.scrollHeight - 2;
      const activeSection =
        (isAtBottom
          ? sections.at(-1)
          : sections
              .filter(
                section =>
                  section.getBoundingClientRect().top <= articleTop + 96
              )
              .at(-1)) ?? sections[0];

      setActiveId(activeSection?.id);
    };

    const onScroll = () => {
      if (animationFrame !== undefined) cancelAnimationFrame(animationFrame);

      animationFrame = requestAnimationFrame(updateActiveItem);
    };

    updateActiveItem();
    articleElement.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      if (animationFrame !== undefined) cancelAnimationFrame(animationFrame);

      articleElement.removeEventListener("scroll", onScroll);
    };
  }, [articleRef, display?.mode, itemIds]);

  const navigate = useCallback(
    (item: ArticleNavigationItem, pageId = item.id) => {
      setActiveId(item.id);

      if (onNavigate) flushSync(() => onNavigate(item));

      if (display?.mode === "pagination") {
        display.setActiveItemId(item.id);
        display.setPageId(pageId);
        articleRef?.current?.scrollTo({ top: 0, behavior: "auto" });

        if (item.id !== pageId) {
          requestAnimationFrame(() => {
            document.getElementById(item.id)?.scrollIntoView({
              behavior: "smooth",
              block: "start",
            });
          });
        }

        return;
      }

      document.getElementById(item.id)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    },
    [articleRef, display, onNavigate]
  );

  return { activeId: selectedId, navigate };
};

export const ArticleNavigationBar = ({
  items,
  className,
  onNavigate,
  scrollContainerRef,
}: ArticleNavigationProps) => {
  const { t } = useTranslation();
  const { preferences } = useLocalPreferences();
  const { activeId, navigate } = useArticleNavigation(
    items,
    onNavigate,
    scrollContainerRef
  );

  const renderItem = (
    item: ArticleNavigationItem,
    depth: number,
    pageId = item.id
  ): ReactNode => {
    const isActive = hasActiveItem(item, activeId);

    return (
      <div key={item.id} className="flex w-full flex-col items-center gap-0.5">
        <HoverCard openDelay={150} closeDelay={100}>
          <HoverCardTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="group/article-node flex h-2.5 w-full items-center justify-center overflow-visible rounded-none p-0 outline-none hover:bg-transparent"
              aria-current={isActive ? "location" : undefined}
              aria-label={item.title}
              onClick={() => navigate(item, pageId)}
            >
              <span
                className={cn(
                  "h-1 w-3.5 origin-left rounded-[2px] transition-[transform,background-color] duration-300 ease-out group-hover/article-node:scale-x-[2] group-hover/article-node:bg-foreground group-focus-visible/article-node:scale-x-[2] group-focus-visible/article-node:bg-foreground",
                  isActive ? "bg-foreground" : "bg-foreground/35"
                )}
              />
            </Button>
          </HoverCardTrigger>
          <HoverCardContent
            side="right"
            align="center"
            sideOffset={16}
            className="w-60"
          >
            <p className="flex flex-wrap items-center gap-2 font-medium">
              {item.icon && <item.icon className="size-4 shrink-0" size={16} />}
              <span>{item.title}</span>
              {item.badge}
            </p>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              <ArticleInlineText>{item.description}</ArticleInlineText>
            </p>
          </HoverCardContent>
        </HoverCard>
        {item.children && item.children.length > 0 && (
          <div className="flex w-full flex-col items-center gap-0.5">
            {item.children.map(child => renderItem(child, depth + 1, pageId))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      className={cn(
        "hidden shrink-0 lg:sticky lg:top-1/2 lg:mr-[calc(var(--article-inline-padding,0px)/2)] lg:-ml-[calc(var(--article-inline-padding,0px)/2)] lg:block lg:h-fit lg:-translate-y-1/2",
        preferences.density === "compact"
          ? "lg:w-12"
          : preferences.density === "comfortable"
            ? "lg:w-20"
            : "lg:w-16",
        className
      )}
    >
      <nav
        aria-label={t("workspace.accessibility.articleNavigation")}
        className="flex flex-col items-center gap-0.5"
      >
        {items.map(item => renderItem(item, 0))}
      </nav>
    </aside>
  );
};

export const ArticleSidebar = ({
  items,
  className,
  onNavigate,
  scrollContainerRef,
}: ArticleNavigationProps) => {
  const { t } = useTranslation();
  const router = useAppRouterActions();
  const display = useContext(ArticleDisplayContext);
  const contextArticleRef = useContext(ArticleScrollContext);
  const articleRef = scrollContainerRef ?? contextArticleRef;
  const { activeId, navigate } = useArticleNavigation(
    items,
    onNavigate,
    scrollContainerRef
  );

  const renderItem = (
    item: ArticleNavigationItem,
    depth: number,
    pageId = item.id
  ): ReactNode => {
    const isActive = hasActiveItem(item, activeId);
    const hasChildren = Boolean(item.children?.length);

    const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      navigate(item, pageId);
    };

    if (depth === 0) {
      return (
        <SidebarMenuItem key={item.id}>
          <SidebarMenuButton
            className="h-auto min-h-8 items-center overflow-visible whitespace-normal break-words py-1.5 leading-5"
            isActive={isActive}
            onClick={() => navigate(item, pageId)}
          >
            {item.icon && <item.icon className="size-3.5 shrink-0" size={14} />}
            <span data-article-title className="min-w-0">
              {item.title}
            </span>
            {item.badge}
          </SidebarMenuButton>
          {hasChildren && (
            <SidebarMenuSub>
              {item.children?.map(child =>
                renderItem(child, depth + 1, pageId)
              )}
            </SidebarMenuSub>
          )}
        </SidebarMenuItem>
      );
    }

    return (
      <SidebarMenuSubItem key={item.id}>
        <SidebarMenuSubButton
          href={`#${item.id}`}
          isActive={isActive}
          className="h-auto min-h-7 items-center overflow-visible whitespace-normal break-words py-1 leading-5"
          onClick={handleClick}
        >
          {item.icon && <item.icon className="size-3.5 shrink-0" size={14} />}
          <span data-article-title className="min-w-0">
            {item.title}
          </span>
          {item.badge}
        </SidebarMenuSubButton>
        {hasChildren && (
          <SidebarMenuSub>
            {item.children?.map(child => renderItem(child, depth + 1, pageId))}
          </SidebarMenuSub>
        )}
      </SidebarMenuSubItem>
    );
  };

  const handleCommandSelect = (id: string) => {
    const pending = [...items];

    while (pending.length) {
      const item = pending.shift()!;

      if (item.id === id) {
        if (onNavigate) flushSync(() => onNavigate(item));

        break;
      }

      if (item.children) pending.push(...item.children);
    }

    const target =
      document.getElementById(id) ??
      articleRef?.current?.querySelector<HTMLElement>(
        `[data-article-operation="${id}"]`
      );

    if (!target) return;

    const root =
      target.closest<HTMLElement>('section[data-article-level="0"]')?.id ?? id;

    if (display?.mode === "pagination") {
      display.setActiveItemId(id);
      display.setPageId(root);
      articleRef?.current?.scrollTo({ top: 0, behavior: "auto" });

      requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      });

      return;
    }

    target.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <Sidebar
        aria-label={t("workspace.accessibility.articleNavigation")}
        className={cn(
          "article-sidebar h-full min-h-0 shrink-0 border-sidebar-border bg-sidebar text-sidebar-foreground",
          className
        )}
      >
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <a
                href="/"
                aria-label="Home"
                className="flex h-8 w-full cursor-pointer items-center gap-2 px-2 focus:outline-none"
                onClick={event => {
                  event.preventDefault();
                  router.push("/");
                }}
              >
                <img
                  src={notegicLogo}
                  alt=""
                  draggable={false}
                  className="size-4 shrink-0 object-contain"
                />
                <span className="text-sm font-semibold tracking-[0.08em] text-sidebar-foreground">
                  Notegic
                </span>
              </a>
            </SidebarMenuItem>
            {(
              display?.headerLinks ?? [
                { label: "Home", href: "/" },
                { label: "Website", href: "/document#website" },
              ]
            )
              .slice(1)
              .map(link => {
                return (
                  <SidebarMenuItem key={link.href}>
                    <SidebarMenuButton asChild>
                      <a
                        href={link.href}
                        onClick={event => {
                          event.preventDefault();
                          router.push(link.href);
                        }}
                      >
                        <BookOpenIcon className="size-4 shrink-0" />
                        <span>{link.label}</span>
                      </a>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
          </SidebarMenu>
        </SidebarHeader>
        <SidebarSeparator className="mx-0 w-full" />
        <SidebarContent className="min-h-0 flex-1">
          <SidebarGroup>
            <SidebarMenu>{items.map(item => renderItem(item, 0))}</SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
        <SidebarSeparator className="mx-0 w-full" />
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton asChild>
                <a href="mailto:notegic@gmail.com">
                  <MailIcon className="size-4 shrink-0" />
                  <span>Contact us</span>
                </a>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton asChild>
                <a
                  href="/document#q-and-a"
                  onClick={event => {
                    event.preventDefault();
                    router.push("/document#q-and-a");
                  }}
                >
                  <CircleHelpIcon className="size-4 shrink-0" />
                  <span>Help</span>
                </a>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <ArticleCommand
        items={items}
        articleRef={articleRef ?? { current: null }}
        onSelect={handleCommandSelect}
      />
    </>
  );
};
