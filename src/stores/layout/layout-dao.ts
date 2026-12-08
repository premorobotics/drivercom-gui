import { createMemo, untrack } from "solid-js";
import { Pages } from "../pages";
import { pageKeys, tabStore } from "./layout";
import { panelStore } from "./layout";
import { PanelSizeContext } from "~/components/workspace/types";
import { createStore } from "solid-js/store";
import {
  TabContext,
  TabListContext,
  TabType,
} from "~/components/workspace/Tab/TabTypes";
import { TabPageType } from "~/components/workspace/Tab/TabTypes";
import { reconcile } from "solid-js/store";
import { unwrap } from "solid-js/store";

type TabKind = "loggingTabPage" | "configTabPage" | "logViewerTabPage";
// TabPageType is a union where only one page is set, so TabPageType[K] is
// `Page | null` and its keyof is `never`. Strip the null to get the page type.
type TabPage<K extends TabKind> = NonNullable<TabPageType[K]>;

export function createLayout(
  page: Pages,
  tabContext?: TabContext[],
  nextFocusId?: string,
) {
  const panelStoreKey = createPageKey(page);
  if (!panelStoreKey) return;
  const tabStoreKey = createPanelStore(panelStoreKey);
  createTabStore(tabStoreKey, tabContext, nextFocusId);
  return tabStoreKey;
}

export function hasPageKey(page: Pages) {
  return pageKeys.has(page);
}

export function getPageKey(page: Pages) {
  return pageKeys.get(page);
}

export function createPageKey(page: Pages) {
  if (!pageKeys.has(page)) {
    const newPanelKey = crypto.randomUUID();
    pageKeys.set(page, newPanelKey);
    return newPanelKey;
  }
  return;
}

export function getPanelStore(panelStoreKey: string) {
  return panelStore.get(panelStoreKey);
}

export function hasPanelStore(panelStoreKey: string) {
  return panelStore.has(panelStoreKey);
}

export function getPanelIds(panelStoreKey: string): string[] {
  const [panelStores] = getPanelStore(panelStoreKey)!;
  const panelIds = panelStores.map((panel) => panel.id);
  return panelIds;
}

export function createPanelStore(panelStoreKey: string) {
  const newPanelId = crypto.randomUUID();
  panelStore.set(
    panelStoreKey,
    createStore<PanelSizeContext[]>([{ id: newPanelId, size: 100 }]),
  );
  return newPanelId;
}

export function createTabStore(
  tabStoreKey: string,
  tabContext?: TabContext[],
  focusedTab?: string,
) {
  tabStore.set(
    tabStoreKey,
    createStore<TabListContext>({
      tabContext: tabContext ?? [],
      focusedTab: focusedTab ?? "",
    }),
  );
}

export function getTabStore(tabStoreKey: string) {
  return tabStore.get(tabStoreKey);
}

export function hasTabStore(tabStoreKey: string) {
  return tabStore.has(tabStoreKey);
}

export function deleteTabStore(tabStoreKey: string) {
  return tabStore.delete(tabStoreKey);
}

export function getTabStoreKeys() {
  return Array.from(tabStore.keys());
}

export function addNewTab(tabStoreKey: string, tabContext: TabContext) {
  if (!hasTabStore(tabStoreKey)) return;
  const [, setTabStores] = tabStore.get(tabStoreKey)!;
  setTabStores("tabContext", (prev) => [...prev, tabContext]);
  setTabStores("focusedTab", tabContext.tab.id);
}

export function deleteTabWithUuid(tabStoreKey: string, deleteTabId: string) {
  if (tabStore.has(tabStoreKey)) {
    const [tabStores, setTabStores] = tabStore.get(tabStoreKey)!;
    const getCurrentTabIndex = tabStores.tabContext.findIndex(
      (tab) => tab.tab.id === deleteTabId,
    );

    if (tabStores.tabContext.length === 1) {
      setTabStores("focusedTab", "");
    } else if (tabStores.focusedTab === deleteTabId) {
      const nextFocusedTabIndex =
        getCurrentTabIndex === 0 ? 0 : getCurrentTabIndex - 1;
      const filteredTabContext = tabStores.tabContext.filter(
        (tab) => tab.tab.id !== deleteTabId,
      );
      const nextFocusedTabId = filteredTabContext[nextFocusedTabIndex].tab.id;
      setTabStores("focusedTab", nextFocusedTabId);
    }

    setTabStores("tabContext", (prev) =>
      prev.filter((tab) => tab.tab.id !== deleteTabId),
    );
  }
}

export function getTabContextWithUuid<K extends TabKind>(
  tabStoreKey: string,
  uuid: string,
  tabPageType: K,
) {
  const tabContext = getTabStore(tabStoreKey);
  if (!tabContext) throw new Error("The key is not existed in tab store");

  const [tab, setTab] = tabContext;
  const current = createMemo(() =>
    tab.tabContext.find((t) => t.tab.id === uuid),
  );
  if (!current()) throw new Error(`Tab "${uuid}" does not exist`);

  const requireTab = () => {
    const t = current();
    if (!t) throw new Error(`Tab "${uuid}" was removed`);
    return t;
  };

  const getTabInfo = () => requireTab().tab;
  const getTabContext = createMemo(
    () => requireTab().tabPage![tabPageType] as TabPage<K>,
  );

  // Non-reactive deep copy for seeding local state. Local state must not share
  // objects with the tab store, because setTabContext's reconcile() mutates
  // stored objects in place. Use getTabContext() for reactive reads instead.
  const getTabContextSnapshot = (): TabPage<K> =>
    untrack(() => structuredClone(unwrap(getTabContext())));

  const setTabContext = <T extends keyof TabPage<K>>(
    key: T,
    value: TabPage<K>[T],
  ) => {
    // Solid's store path types cannot follow a generic K, so the path is cast
    // here. Callers are still checked by the signature above.
    setTab(
      "tabContext",
      (t) => t.tab.id === uuid,
      "tabPage",
      tabPageType as TabKind,
      key as never,
      // Clone so the store never shares objects with the caller; reconcile
      // mutates stored arrays in place and would corrupt the caller's copy.
      reconcile(structuredClone(unwrap(value)) as never),
    );
  };

  const setTabInfo = <K extends keyof TabType>(key: K, value: TabType[K]) => {
    setTab(
      "tabContext",
      (t) => t.tab.id === uuid,
      "tab",
      key,
      structuredClone(unwrap(value)) as never,
    );
  };

  return {
    getTabInfo,
    getTabContext,
    getTabContextSnapshot,
    setTabInfo,
    setTabContext,
  };
}
