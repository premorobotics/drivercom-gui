import {
  createContext,
  createEffect,
  JSX,
  on,
  Show,
  useContext,
} from "solid-js";
import * as Tabs from "~/components/ui/tabs.tsx";
import { Tab } from "./Tab.tsx";
import { For } from "solid-js/web";
import { PanelContext } from "../Panel/Panel.tsx";
import { createSignal } from "solid-js";
import { toaster } from "~/components/ui/toast.tsx";
import { TabContext } from "./TabTypes.ts";
import { TabLocation } from "../types.ts";
import { CreateToasterReturn } from "@ark-ui/solid";
import {
  addNewTab,
  createTabStore,
  deleteTabStore,
  deleteTabWithUuid,
  getTabStore,
  getTabStoreKeys,
  hasTabStore,
} from "~/stores/layout/layout-dao.ts";

export type TabListProps = {
  id: string;
  onDraggingTab?: (
    location: TabLocation,
    mouseX: number,
    mouseY: number,
  ) => void;
  onTabDragEnd?: (newPanelKey?: string) => void;
  onDeleteTabList?: () => void;
};

type TabPageContentProps = {
  key: string;
  tabId: string;
  toaster: CreateToasterReturn;
};

export const TabPageContext = createContext<TabPageContentProps>();

export function TabList(
  props: JSX.HTMLAttributes<HTMLDivElement> & {
    onCreateTab?: (key: string) => void;
    createButton?: JSX.Element;
  },
) {
  const tabListProps = useContext(PanelContext);
  if (!tabListProps) return;
  if (!hasTabStore(tabListProps.id)) return;

  const getTabContexts = getTabStore(tabListProps.id)!;
  const [getTab, setTab] = getTabContexts;

  createEffect(
    on(
      () => getTab.tabContext.length,
      () => {
        if (getTab.tabContext.length === 0) {
          tabListProps.onDeleteTabList?.();
          deleteTabStore(tabListProps.id);
        }
      },
      { defer: true },
    ),
  );

  const parseTabLocation = (
    clientX: number,
    clientY: number,
    tabId: string,
    tabListId: string,
  ): TabLocation => {
    const tabListContainer = document.getElementById(tabListId)!;
    const tabListContainerStart = tabListContainer.offsetLeft;
    const tabListContainerWidth = tabListContainer.offsetWidth;
    const tabListContainerWidthQuarter = tabListContainerWidth * 0.25;
    const tabListContainerEnd = tabListContainerStart + tabListContainerWidth;
    const leftSection = tabListContainerStart + tabListContainerWidthQuarter;
    const rightSection = tabListContainerEnd - tabListContainerWidthQuarter;

    const tabListContainerTop = tabListContainer.offsetTop;
    const tabListContainerHeight = tabListContainer.offsetHeight;
    const tabListContainerHeightQuater = tabListContainerHeight * 0.25;
    const tabListContainerBottom = tabListContainerTop + tabListContainerHeight;

    const tabTriggerGroup = document
      .getElementById(tabId)!
      .getBoundingClientRect();
    const tabBottom = tabTriggerGroup.bottom;
    const topSection = tabBottom + tabListContainerHeightQuater;
    const bottomSection = tabListContainerBottom - tabListContainerHeightQuater;

    const root = document.getElementById("main-container")!;
    const rootStart = root.offsetLeft;
    const rootEnd = root.offsetWidth;
    const divTop = root.offsetTop;
    const divBottom = root.offsetHeight;

    // Return tab location to none when cursor went out from div.
    if (clientX >= rootEnd || clientX <= rootStart) return "none";
    if (clientY >= divBottom || clientY <= divTop) return "none";

    if (clientX >= tabListContainerEnd || clientX <= tabListContainerStart)
      return "otherPanel";
    if (clientY >= tabListContainerBottom || clientY <= tabListContainerTop)
      return "otherPanel";

    if (clientY > tabListContainerTop && tabBottom >= clientY) return "tabList";

    if (getTab.tabContext.length < 2) return "centerSplitter";
    if (clientY > tabBottom && topSection >= clientY) return "topSplitter";
    if (clientY > bottomSection && tabListContainerBottom >= clientY)
      return "bottomSplitter";
    if (clientY > topSection && bottomSection >= clientY) {
      if (clientX > tabListContainerStart && leftSection > clientX)
        return "leftSplitter";
      if (clientX > leftSection && rightSection >= clientX)
        return "centerSplitter";
      if (clientX > rightSection && tabListContainerEnd >= clientX)
        return "rightSplitter";
    }
    return "none";
  };

  const moveTabToOtherTabList = (
    mouseX: number,
    mouseY: number,
    draggedTab: TabContext,
  ) => {
    let nextPanelIndex: number = -1;
    const tabContextKeys = getTabStoreKeys();

    for (let i = 0; i < tabContextKeys.length; i++) {
      const tabStoreKey = tabContextKeys[i];
      const tabContainer = document.getElementById(`tabs:${tabStoreKey}`);
      if (tabContainer) {
        const left = tabContainer.offsetLeft;
        const right = left + tabContainer.offsetWidth;
        const top = tabContainer.offsetTop;
        const bottomt = top + tabContainer.offsetHeight;

        if (
          left < mouseX &&
          mouseX < right &&
          top < mouseY &&
          mouseY < bottomt
        ) {
          nextPanelIndex = i;
          break;
        }
      }
    }

    if (nextPanelIndex < 0) return;
    const nextTabList = tabContextKeys[nextPanelIndex];
    addNewTab(nextTabList, draggedTab);
  };

  const [isTabClicked, setIsTabClicked] = createSignal<boolean>(true);
  const [tabRender, setTabRender] = createSignal<boolean>(true);

  return (
    <>
      <Tabs.Root
        id={tabListProps.id}
        fitted
        width="100%"
        height="100%"
        value={getTab.focusedTab}
        outline="1px"
        gap="0"
        onValueChange={(tabDetails) => {
          if (!isTabClicked()) {
            setIsTabClicked(true);
            return;
          }
          if (getTab.focusedTab !== tabDetails.value) {
            setTab("focusedTab", tabDetails.value);
          }
        }}
      >
        <Show when={tabRender()}>
          <Tab
            key={tabListProps.id}
            style={{
              height: "3rem",
            }}
            createButton={props.createButton}
            onCreateTab={
              props.onCreateTab
                ? () => {
                    props.onCreateTab?.(tabListProps.id);
                  }
                : undefined
            }
            onDeleteTab={(tabId) => {
              deleteTabWithUuid(tabListProps.id, tabId);
              setIsTabClicked(false);
            }}
            onTabDragEnd={(mouseX: number, mouseY: number, tabId: string) => {
              const tabListId = `tabs:${tabListProps.id}`;
              const tabLocation = parseTabLocation(
                mouseX,
                mouseY,
                tabId,
                tabListId,
              );
              let newTabListKey: string | undefined = undefined;

              if (
                tabLocation === "rightSplitter" ||
                tabLocation === "leftSplitter" ||
                tabLocation === "topSplitter" ||
                tabLocation === "bottomSplitter" ||
                tabLocation === "otherPanel"
              ) {
                const draggedTab = getTab.tabContext.find(
                  (tab) => tab.tab.id === tabId,
                );
                if (!draggedTab) return;
                if (tabLocation === "otherPanel") {
                  moveTabToOtherTabList(mouseX, mouseY, draggedTab);
                } else {
                  if (getTab.tabContext.length <= 1) return;
                  newTabListKey = crypto.randomUUID();
                  createTabStore(
                    newTabListKey,
                    [draggedTab],
                    draggedTab.tab.id,
                  );
                }
                deleteTabWithUuid(tabListProps.id, tabId);
              } else {
                setTabRender(false);
                setTab("focusedTab", tabId);
                setTabRender(true);
              }

              tabListProps.onTabDragEnd?.(newTabListKey);
            }}
            onTabDragging={(mouseX: number, mouseY: number, tabId: string) => {
              const tabListId = `tabs:${tabListProps.id}`;
              const tabLocation = parseTabLocation(
                mouseX,
                mouseY,
                tabId,
                tabListId,
              );

              const tabList = getTab.tabContext;
              const updateTabLocation =
                (tabLocation === "rightSplitter" && tabList.length <= 1) ||
                (tabLocation === "leftSplitter" && tabList.length <= 1)
                  ? "centerSplitter"
                  : tabLocation;

              tabListProps.onDraggingTab?.(updateTabLocation, mouseX, mouseY);
            }}
            onTabDragCancel={(tabId) => {
              setTabRender(false);
              setTab("focusedTab", tabId);
              setTabRender(true);
              tabListProps.onDraggingTab?.("none", 0, 0);
              tabListProps.onTabDragEnd?.();
            }}
          />
        </Show>
        <For each={getTab.tabContext}>
          {(tabCtx) => {
            return (
              <Show when={tabCtx.tab.id === getTab.focusedTab}>
                <div
                  style={{
                    width: "100%",
                    height: `calc(100% - 2rem)`,
                    padding: "0",
                  }}
                >
                  <TabPageContext.Provider
                    value={{
                      key: tabListProps.id,
                      tabId: tabCtx.tab.id,
                      toaster: toaster,
                    }}
                  >
                    {props.children}
                  </TabPageContext.Provider>
                </div>
              </Show>
            );
          }}
        </For>
      </Tabs.Root>
    </>
  );
}
