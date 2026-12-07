import { JSX } from "solid-js/jsx-runtime";
import { Show } from "solid-js/web";
import { For } from "solid-js/web";
import * as Splitter from "~/components/ui/splitter.tsx";
import { PanelOrientation, TabLocation } from "../types.ts";
import { PanelLayoutProvider } from "./PanelLayoutProvider.tsx";
import { PanelSizeContext } from "../types.ts";
import { Accessor, createSignal, Setter } from "solid-js";

export function PanelGroup(props: {
  panelStoreKey: string;
  panels: Accessor<PanelSizeContext[]>;
  setPanels?: Setter<PanelSizeContext[]>;
  orientation: PanelOrientation;
  children: JSX.Element;
}) {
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

  return (
    <Splitter.Root
      orientation={props.orientation}
      size={props.panels().map((ctx) => ctx.size)}
      panels={props.panels().map((ctx) => {
        return { id: ctx.id };
      })}
      onResize={(resizeDetails) => {
        const size: number[] = resizeDetails.size;
        const updatedSizes: PanelSizeContext[] = size.map((num, i) => {
          return {
            id: props.panels()[i].id,
            size: num,
            childPanel: props.panels()[i].childPanel,
          } as PanelSizeContext;
        });
        props.setPanels?.(updatedSizes);
      }}
      gap="0.5"
    >
      <For each={props.panels()}>
        {(panel, index) => {
          return (
            <>
              <Show when={index() !== 0}>
                <Splitter.ResizeTrigger
                  id={`${props.panels()[index() - 1].id}:${panel.id}`}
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
              <Splitter.Panel id={panel.id}>
                <Show
                  when={panel.childPanel}
                  fallback={
                    <PanelLayoutProvider
                      id={panel.id}
                      key={props.panelStoreKey}
                      onCreatePanel={(tabLocation, newPanelKey) => {
                        if (
                          tabLocation === "leftSplitter" ||
                          tabLocation === "rightSplitter"
                        ) {
                          const newSplit = splitTab(
                            tabLocation,
                            index(),
                            props.panels(),
                            newPanelKey,
                          );
                          props.setPanels?.(newSplit);
                        }
                      }}
                      onDeletePanel={() => {
                        const currentPanel = props.panels();
                        if (currentPanel.length > 1) {
                          props.setPanels?.((prev) =>
                            prev.filter((_, i) => i !== index()),
                          );
                        }
                      }}
                    >
                      {props.children}
                    </PanelLayoutProvider>
                  }
                >
                  <PanelGroup
                    panelStoreKey={props.panelStoreKey}
                    panels={
                      createSignal(panel.childPanel!.panelContexts ?? [])[0]
                    }
                    orientation={panel.childPanel!.orientation}
                  >
                    {props.children}
                  </PanelGroup>
                </Show>
              </Splitter.Panel>
            </>
          );
        }}
      </For>
    </Splitter.Root>
  );
}
