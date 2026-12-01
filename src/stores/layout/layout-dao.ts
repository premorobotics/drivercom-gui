import { createSignal } from "solid-js";
import { Pages } from "../pages";
import { pageKeys } from "./layout";
import { panelStore } from "./layout";
import { PanelSizeContext } from "~/components/workspace/types";
import { tabStore } from "./layout";
import { createStore } from "solid-js/store";
import {
  TabContext,
  TabListContext,
} from "~/components/workspace/Tab/TabTypes";

type TabKind = "loggingTabPage" | "configTabPage" | "logViewerTabPage";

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

export function createPageKey(page: Pages) {
  if (!pageKeys.has(page)) {
    const newPanelKey = crypto.randomUUID();
    pageKeys.set(page, newPanelKey);
    return newPanelKey;
  }
  return;
}

export function createPanelStore(panelStoreKey: string) {
  const newPanelId = crypto.randomUUID();
  panelStore.set(
    panelStoreKey,
    createSignal<PanelSizeContext[]>([{ id: newPanelId, size: 100 }]),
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

export function getTabContext(tabStoreKey: string) {
  return tabStore.get(tabStoreKey);
}

export function getTabContextWithUuid(tabStoreKey: string, uuid: string) {
  const tabContext = getTabContext(tabStoreKey);
  if (!tabContext) return;
  const index = tabContext[0].tabContext.findIndex(
    (tab) => tab.tab.id === uuid,
  );
  return { tabContext, index };
}
