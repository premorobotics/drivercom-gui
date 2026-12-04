import { JSX } from "solid-js/jsx-runtime";
import { Show } from "solid-js/web";
import { For } from "solid-js/web";
import * as Splitter from "~/components/ui/splitter.tsx";
import { TabLocation } from "../types.ts";
import { createSignal, onMount } from "solid-js";
import { PanelLayoutProvider } from "./PanelLayoutProvider.tsx";
import { PanelSizeContext } from "../types.ts";
import { getPageKey, getPanelStore, hasPageKey, hasPanelStore } from "~/stores/layout/layout-dao.ts";
import { Pages } from "~/stores/pages.ts";
import { getPanelIds } from "~/stores/layout/layout-dao.ts";

export type PanelLayoutProps = JSX.HTMLAttributes<HTMLDivElement> & {
  id: Pages;
};

export function PanelLayout(props: PanelLayoutProps) {
  if (!hasPageKey(props.id)) return;
  const panelStoreKey = getPageKey(props.id)!
  if (!hasPanelStore(panelStoreKey)) return;
  const [getPanelContext, setPanelContext] = getPanelStore(panelStoreKey)!

  const [render, setRender] = createSignal<boolean>(false);
  onMount(() => {
    if (getPanelContext().length === 0) {
      const uuid = getCryptoUUID();
      setPanelContext( [{ id: uuid, size: 100 }]);
    }
    if (getPanelContext().length >= 1) {
      setRender(true);
    }
  });

  const splitTab = (
    location: TabLocation,
    index: number,
    panels: PanelSizeContext[],
    newPanelKey: string,
  ): PanelSizeContext[] => {
    const panelIndex = location === "rightSplitter" ? index + 1 : index;

    const currentLength = panels.length + 1;
    const newSize = 100 / currentLength;

    const newPanel: PanelSizeContext = {
      id: newPanelKey,
      size: newSize,
    };

    const newSizePanels = panels.map((panel) => {
      return {
        id: panel.id,
        size: newSize,
      };
    });

    const updatePanels = [
      ...newSizePanels.slice(0, panelIndex),
      newPanel,
      ...newSizePanels.slice(panelIndex),
    ];
    return updatePanels;
  };

  function getCryptoUUID(): string {
    const uuid: string = crypto.randomUUID();
    return uuid;
  }

  return (
    <Show when={render()}>
      <Splitter.Root
        size={getPanelContext().map((ctx) => ctx.size)}
        panels={getPanelContext().map((ctx) => {
          return { id: ctx.id };
        })}
        onResize={(resizeDetails) => {
          const size: number[] = resizeDetails.size;
          const ids = getPanelContext().map((ctx) => ctx.id);
          const updatedSizes: PanelSizeContext[] = size.map((num, i) => {
            return {
              id: ids[i],
              size: num,
            } as PanelSizeContext;
          });
          setPanelContext(updatedSizes);
        }}
        gap="0.5"
      >
        <For each={getPanelContext().map((ctx) => ctx.id)}>
          {(id, index) => {
            return (
              <>
                <Show when={index() !== 0}>
                  <Splitter.ResizeTrigger
                    id={`${getPanelIds(panelStoreKey)[index() - 1]}:${id}`}
                    width="4px"
                    padding="0"
                    opacity="0%"
                    transition="opacity 0.3s ease"
                    onMouseEnter={(e) => {
                      e.currentTarget.style.opacity = "100%";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.opacity = "0%";
                    }}
                  />
                </Show>
                <PanelLayoutProvider
                  id={id}
                  key={panelStoreKey}
                  onCreatePanel={(tabLocation, newPanelKey) => {
                    if (
                      tabLocation === "leftSplitter" ||
                      tabLocation === "rightSplitter"
                    ) {
                      const newSplit = splitTab(
                        tabLocation,
                        index(),
                        getPanelContext(),
                        newPanelKey,
                      );
                      setPanelContext(newSplit);
                    }
                  }}
                  onDeletePanel={() => {
                    const currentPanel = getPanelContext();
                    if (currentPanel.length > 1) {
                      setPanelContext(
                       (prev) => prev.filter((_, i) => i !== index()),
                      );
                    }
                  }}
                >
                  {props.children}
                </PanelLayoutProvider>
              </>
            );
          }}
        </For>
      </Splitter.Root>
    </Show>
  );
}
