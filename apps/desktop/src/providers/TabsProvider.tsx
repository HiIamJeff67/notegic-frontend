import {
  LocalStorage,
  LocalStorageKey,
} from "@packages/lib/storage/localStorage";
import { useLocation, useRouter } from "@tanstack/react-router";
import {
  createContext,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession } from "@/hooks/useSession";

export const desktopHomePath = "/app/home";

const tabHistoryLimit = 50;
const closedTabsLimit = 10;

export interface TabEntry {
  path: string;
  title: string | null;
}

export interface Tab {
  id: string;
  entries: TabEntry[];
  index: number;
}

interface TabsState {
  tabs: Tab[];
  activeTabId: string;
}

export interface TabsContextType {
  tabs: Tab[];
  activeTabId: string;
  canGoBack: boolean;
  canGoForward: boolean;
  canReopenClosedTab: boolean;
  openTab: () => void;
  activateTab: (tabId: string) => void;
  closeTab: (tabId: string) => void;
  closeOtherTabs: (tabId: string) => void;
  reopenClosedTab: () => void;
  goBack: () => void;
  goForward: () => void;
  updateActiveTabTitle: (title: string) => void;
}

export const TabsContext = createContext<TabsContextType | undefined>(
  undefined
);

const createTab = (path: string): Tab => ({
  id: crypto.randomUUID(),
  entries: [{ path, title: null }],
  index: 0,
});

const isTabsState = (value: unknown): value is TabsState => {
  if (!value || typeof value !== "object") return false;

  const { tabs, activeTabId } = value as Partial<TabsState>;

  return (
    Array.isArray(tabs) &&
    tabs.length > 0 &&
    tabs.some(tab => tab?.id === activeTabId) &&
    tabs.every(
      tab =>
        typeof tab?.id === "string" &&
        Array.isArray(tab.entries) &&
        Number.isInteger(tab.index) &&
        tab.index >= 0 &&
        tab.index < tab.entries.length &&
        tab.entries.every(
          entry =>
            typeof entry?.path === "string" &&
            entry.path.startsWith("/app/") &&
            (entry.title === null || typeof entry.title === "string")
        )
    )
  );
};

const getCurrentEntry = (tab: Tab) => tab.entries[tab.index];

export const TabsProvider = ({ children }: { children: ReactNode }) => {
  const router = useRouter();
  const location = useLocation();
  const session = useSession();
  const publicId = session.account?.publicId;
  const currentPath = location.href;

  const [state, setState] = useState<TabsState>(() => {
    const stored = LocalStorage.getItemByKey(
      LocalStorageKey.desktopTabs,
      publicId
    );
    if (isTabsState(stored)) return stored;

    const tab = createTab(currentPath);
    return { tabs: [tab], activeTabId: tab.id };
  });
  const [closedTabs, setClosedTabs] = useState<Tab[]>([]);
  const isRestoredRef = useRef(false);

  const activeTab =
    state.tabs.find(tab => tab.id === state.activeTabId) ?? state.tabs[0];

  const showPath = useCallback(
    (path: string) => {
      if (path !== router.state.location.href) router.history.replace(path);
    },
    [router]
  );

  useEffect(() => {
    if (!isRestoredRef.current) {
      isRestoredRef.current = true;
      const restoredPath = getCurrentEntry(activeTab).path;

      if (restoredPath !== currentPath) {
        showPath(restoredPath);
        return;
      }
    }

    setState(prev => {
      const tab = prev.tabs.find(
        candidate => candidate.id === prev.activeTabId
      );
      if (!tab || getCurrentEntry(tab).path === currentPath) return prev;

      const entries = [
        ...tab.entries.slice(0, tab.index + 1),
        { path: currentPath, title: null },
      ].slice(-tabHistoryLimit);

      return {
        ...prev,
        tabs: prev.tabs.map(candidate =>
          candidate.id === tab.id
            ? { ...candidate, entries, index: entries.length - 1 }
            : candidate
        ),
      };
    });
  }, [currentPath]);

  useEffect(() => {
    LocalStorage.setItem(LocalStorageKey.desktopTabs, state, publicId);
  }, [publicId, state]);

  const activateTab = useCallback(
    (tabId: string) => {
      const tab = state.tabs.find(candidate => candidate.id === tabId);
      if (!tab) return;

      setState(prev => ({ ...prev, activeTabId: tabId }));
      showPath(getCurrentEntry(tab).path);
    },
    [showPath, state.tabs]
  );

  const openTab = useCallback(() => {
    const tab = createTab(desktopHomePath);

    setState(prev => ({ tabs: [...prev.tabs, tab], activeTabId: tab.id }));
    showPath(desktopHomePath);
  }, [showPath]);

  const closeTabs = useCallback(
    (closingIds: string[]) => {
      const closing = state.tabs.filter(tab => closingIds.includes(tab.id));
      if (closing.length === 0) return;

      const remaining = state.tabs.filter(tab => !closingIds.includes(tab.id));
      const closingIndex = state.tabs.findIndex(
        tab => tab.id === state.activeTabId
      );
      const nextActive = closingIds.includes(state.activeTabId)
        ? (remaining[Math.min(closingIndex, remaining.length - 1)] ??
          createTab(desktopHomePath))
        : activeTab;

      setClosedTabs(prev => [...prev, ...closing].slice(-closedTabsLimit));
      setState({
        tabs: remaining.length > 0 ? remaining : [nextActive],
        activeTabId: nextActive.id,
      });
      showPath(getCurrentEntry(nextActive).path);
    },
    [activeTab, showPath, state.activeTabId, state.tabs]
  );

  const closeTab = useCallback(
    (tabId: string) => closeTabs([tabId]),
    [closeTabs]
  );

  const closeOtherTabs = useCallback(
    (tabId: string) =>
      closeTabs(state.tabs.filter(tab => tab.id !== tabId).map(tab => tab.id)),
    [closeTabs, state.tabs]
  );

  const reopenClosedTab = useCallback(() => {
    const tab = closedTabs.at(-1);
    if (!tab) return;

    setClosedTabs(prev => prev.slice(0, -1));
    setState(prev => ({ tabs: [...prev.tabs, tab], activeTabId: tab.id }));
    showPath(getCurrentEntry(tab).path);
  }, [closedTabs, showPath]);

  const moveActiveTab = useCallback(
    (step: -1 | 1) => {
      const index = activeTab.index + step;
      const entry = activeTab.entries[index];
      if (!entry) return;

      setState(prev => ({
        ...prev,
        tabs: prev.tabs.map(tab =>
          tab.id === activeTab.id ? { ...tab, index } : tab
        ),
      }));
      showPath(entry.path);
    },
    [activeTab, showPath]
  );

  const goBack = useCallback(() => moveActiveTab(-1), [moveActiveTab]);
  const goForward = useCallback(() => moveActiveTab(1), [moveActiveTab]);

  const updateActiveTabTitle = useCallback((title: string) => {
    setState(prev => {
      const tab = prev.tabs.find(
        candidate => candidate.id === prev.activeTabId
      );
      if (!tab || getCurrentEntry(tab).title === title) return prev;

      return {
        ...prev,
        tabs: prev.tabs.map(candidate =>
          candidate.id === tab.id
            ? {
                ...candidate,
                entries: candidate.entries.map((entry, index) =>
                  index === candidate.index ? { ...entry, title } : entry
                ),
              }
            : candidate
        ),
      };
    });
  }, []);

  const value = useMemo<TabsContextType>(
    () => ({
      tabs: state.tabs,
      activeTabId: activeTab.id,
      canGoBack: activeTab.index > 0,
      canGoForward: activeTab.index < activeTab.entries.length - 1,
      canReopenClosedTab: closedTabs.length > 0,
      openTab,
      activateTab,
      closeTab,
      closeOtherTabs,
      reopenClosedTab,
      goBack,
      goForward,
      updateActiveTabTitle,
    }),
    [
      activateTab,
      activeTab,
      closeOtherTabs,
      closeTab,
      closedTabs.length,
      goBack,
      goForward,
      openTab,
      reopenClosedTab,
      state.tabs,
      updateActiveTabTitle,
    ]
  );

  return <TabsContext.Provider value={value}>{children}</TabsContext.Provider>;
};
