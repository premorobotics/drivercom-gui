import { createContext, JSX, useContext } from "solid-js";
import { TabListProps } from "../Tab/TabList.tsx";
import { PanelSizeContext, TabLocation } from "../types.ts";
import { TabListContext } from "../Tab/TabTypes.ts";
import { createSignal } from "solid-js";
import { Show } from "solid-js";
//@ts-ignore Has an Any type error
import { Stack } from "styled-system/jsx/stack.mjs";
import * as Splitter from "~/components/ui/splitter.tsx";
import { PanelLayoutContext } from "./PanelContext.tsx";
import { getTabStoreKeys, hasPanelStore } from "~/stores/layout/layout-dao.ts";

export type PanelContext = {
  id: string;
  childContext: PanelSizeContext[];
  tabContext: TabListContext[];
};

export const PanelContext = createContext<TabListProps>();

export function Panel(props: JSX.HTMLAttributes<HTMLDivElement>) {
  const panelLayoutCtx = useContext(PanelLayoutContext);
  if (!panelLayoutCtx) return;
  if (!hasPanelStore(panelLayoutCtx.key)) return;

  const [currentDraggingTabLocation, setCurrentDraggingTabLocation] =
    createSignal<TabLocation>("none");
  const [isDragging, setIsDragging] = createSignal<boolean>(false);
  const [nextPanel, setNextPanel] = createSignal<string | null>(null);

  const getNextPanel = (
    panelIds: string[],
    mouseX: number,
    mouseY: number,
  ): string | null => {
    let nextPanel: string | null = null;
    for (let i = 0; i < panelIds.length; i++) {
      const panelId = panelIds[i];
      const panel = document.getElementById(`tabs:${panelId}`);
      if (panel) {
        const clientRect = panel.getBoundingClientRect();
        if (clientRect.left < mouseX && mouseX < clientRect.right) {
          if (clientRect.top < mouseY && mouseY < clientRect.bottom) {
            nextPanel = panelId;
            break;
          }
        }
      }
    }
    return nextPanel;
  };

  return (
    <>
      <Splitter.Panel
        id={panelLayoutCtx.id}
        style={{
          width: "100%",
          height: "100%",
          "border-radius": "0",
          "border-top-width": "0",
          padding: "0",
        }}
      >
        <PanelContext.Provider
          value={{
            id: panelLayoutCtx.id,
            onDraggingTab: (tabLocation, mouseX, mouseY) => {
              if (tabLocation !== currentDraggingTabLocation()) {
                setCurrentDraggingTabLocation(tabLocation);
                setIsDragging(true);
              }

              if (
                nextPanel() !== getNextPanel(getTabStoreKeys(), mouseX, mouseY)
              ) {
                setNextPanel(getNextPanel(getTabStoreKeys(), mouseX, mouseY));
              }
            },
            onTabDragEnd: (newPanelKey) => {
              if (
                currentDraggingTabLocation() === "leftSplitter" ||
                currentDraggingTabLocation() === "rightSplitter" ||
                currentDraggingTabLocation() === "topSplitter" ||
                currentDraggingTabLocation() === "bottomSplitter"
              ) {
                panelLayoutCtx.onCreatePanel?.(
                  currentDraggingTabLocation(),
                  newPanelKey!,
                );
              }
              setIsDragging(false);
              setCurrentDraggingTabLocation("none");
            },
            onDeleteTabList: () => {
              panelLayoutCtx.onDeletePanel?.();
            },
          }}
        >
          {props.children}
        </PanelContext.Provider>
      </Splitter.Panel>
      <Show when={isDragging()}>
        <Stack
          style={{
            "pointer-events": "none",
            "z-index": "1",
            width:
              currentDraggingTabLocation() !== "leftSplitter" &&
              currentDraggingTabLocation() !== "rightSplitter"
                ? `${document.getElementById(`tabs:${panelLayoutCtx.id}`)!.offsetWidth}px`
                : `${
                    document.getElementById(`tabs:${panelLayoutCtx.id}`)!
                      .offsetWidth / 2
                  }px`,
            left:
              currentDraggingTabLocation() === "rightSplitter"
                ? `${
                    document.getElementById(`tabs:${panelLayoutCtx.id}`)!
                      .offsetLeft +
                    document.getElementById(`tabs:${panelLayoutCtx.id}`)!
                      .offsetWidth /
                      2
                  }px`
                : `${document.getElementById(`tabs:${panelLayoutCtx.id}`)!.offsetLeft}px`,
            opacity:
              currentDraggingTabLocation() === "none" ||
              currentDraggingTabLocation() === "tabList"
                ? "0%"
                : "10%",
            height:
              currentDraggingTabLocation() === "topSplitter" ||
              currentDraggingTabLocation() === "bottomSplitter"
                ? `${
                    (document.getElementById(`tabs:${panelLayoutCtx.id}`)!
                      .offsetHeight -
                      document.getElementById(`tabs:${panelLayoutCtx.id}:list`)!
                        .offsetHeight) *
                    0.5
                  }px`
                : currentDraggingTabLocation() === "otherPanel"
                  ? `${
                      document.getElementById(`tabs:${panelLayoutCtx.id}`)!
                        .offsetHeight
                    }px`
                  : `${
                      document.getElementById(`tabs:${panelLayoutCtx.id}`)!
                        .offsetHeight -
                      document.getElementById(`tabs:${panelLayoutCtx.id}:list`)!
                        .offsetHeight
                    }px`,
            top:
              currentDraggingTabLocation() !== "otherPanel"
                ? currentDraggingTabLocation() === "bottomSplitter"
                  ? `${
                      document.getElementById(`tabs:${panelLayoutCtx.id}`)!
                        .offsetTop +
                      document.getElementById(`tabs:${panelLayoutCtx.id}:list`)!
                        .offsetHeight +
                      (document.getElementById(`tabs:${panelLayoutCtx.id}`)!
                        .offsetHeight -
                        document.getElementById(
                          `tabs:${panelLayoutCtx.id}:list`,
                        )!.offsetHeight) *
                        0.5
                    }px`
                  : `${
                      document.getElementById(`tabs:${panelLayoutCtx.id}`)!
                        .offsetTop +
                      document.getElementById(`tabs:${panelLayoutCtx.id}:list`)!
                        .offsetHeight
                    }px`
                : `${
                    document.getElementById(`tabs:${panelLayoutCtx.id}`)!
                      .offsetTop
                  }px`,
            position: "absolute",
          }}
          backgroundColor="fg.default"
          pointerEvent="none"
        />
      </Show>
      <Show
        when={
          currentDraggingTabLocation() === "otherPanel" &&
          isDragging() &&
          nextPanel() !== null &&
          document.getElementById(`tabs:${nextPanel()}`)
        }
      >
        <Stack
          style={{
            width: `${
              document.getElementById(`tabs:${nextPanel()}`)!.offsetWidth
            }px`,
            left: `${
              document.getElementById(`tabs:${nextPanel()}`)!.offsetLeft
            }px`,
            opacity: "10%",
            height: `${
              document.getElementById(`tabs:${nextPanel()}`)!.offsetHeight
            }px`,
            top: `${
              document.getElementById(`tabs:${nextPanel()}`)!.offsetTop
            }px`,
            position: "absolute",
            "z-index": 10,
          }}
          backgroundColor="fg.default"
          pointerEvent="none"
        />
      </Show>
    </>
  );
}
