import { JSX } from "solid-js/jsx-runtime";
import { Show } from "solid-js/web";
import { For } from "solid-js/web";
import * as Splitter from "~/components/ui/splitter.tsx";
import { PanelOrientation, TabLocation } from "../types.ts";
import { PanelLayoutProvider } from "./PanelLayoutProvider.tsx";
import { PanelSizeContext } from "../types.ts";
import { createStore } from "solid-js/store";
import { css } from "styled-system/css/css";

export function PanelGroup(props: {
  panelStoreKey: string;
  panels: PanelSizeContext[];
  orientation: PanelOrientation;
  children: JSX.Element;
  onChangeParentPanel?: () => void;
}) {
  const [panels, setPanels] = createStore(props.panels);

  const splitTab = (
    location: TabLocation,
    index: number,
    panels: PanelSizeContext[],
    newPanelKey: string,
  ): PanelSizeContext[] => {
    const panelIndex =
      location === "rightSplitter" || location === "bottomSplitter"
        ? index + 1
        : index;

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
        childPanel: panel.childPanel,
      };
    });

    const updatePanels = [
      ...newSizePanels.slice(0, panelIndex),
      newPanel,
      ...newSizePanels.slice(panelIndex),
    ];
    return updatePanels;
  };

  const createNestedPanel = (
    orientation: PanelOrientation,
    panelId: string,
    tabLocation: TabLocation,
    index: number,
    newPanelKey: string,
  ) => {
    setPanels((prev) => {
      const newParentPanelKey = crypto.randomUUID();
      const newUpdate = prev.map((prevPanel) => {
        if (prevPanel.id === panelId) {
          const newSizeContext: PanelSizeContext = {
            id: newParentPanelKey,
            size: prevPanel.size,
            childPanel: {
              orientation: orientation,
              panelContexts: splitTab(
                tabLocation,
                index,
                [prevPanel],
                newPanelKey,
              ),
            },
          };
          return newSizeContext;
        } else {
          return prevPanel;
        }
      });
      return newUpdate;
    });
  };

  return (
    <Splitter.Root
      orientation={props.orientation}
      defaultSize={panels.map((ctx) => ctx.size)}
      panels={panels.map((ctx) => {
        return { id: ctx.id };
      })}
      onResizeEnd={(resizeDetails) => {
        const size: number[] = resizeDetails.size;
        const updatedSizes: PanelSizeContext[] = size.map((num, i) => {
          return {
            id: panels[i].id,
            size: num,
            childPanel: panels[i].childPanel,
          } as PanelSizeContext;
        });
        setPanels(updatedSizes);
      }}
      gap="0"
    >
      <For each={panels}>
        {(panel, index) => {
          return (
            <>
              <Show when={index() !== 0}>
                <Splitter.ResizeTrigger
                  id={`${panels[index() - 1].id}:${panel.id}`}
                  padding="0"
                  borderRadius="0"
                  background="gray.5"
                  class={css({
                    _vertical: {
                      borderBottomWidth: "1px",
                    },
                  })}
                />
              </Show>
              <Splitter.Panel
                id={panel.id}
                borderRadius="0"
                padding="0"
                borderWidth="0"
              >
                <Show
                  when={panel.childPanel}
                  fallback={
                    <PanelLayoutProvider
                      id={panel.id}
                      key={props.panelStoreKey}
                      onCreatePanel={(tabLocation, newPanelKey) => {
                        if (props.orientation == "horizontal") {
                          if (
                            tabLocation === "leftSplitter" ||
                            tabLocation === "rightSplitter"
                          ) {
                            const newSplit = splitTab(
                              tabLocation,
                              index(),
                              panels,
                              newPanelKey,
                            );
                            setPanels(newSplit);
                          } else {
                            createNestedPanel(
                              "vertical",
                              panel.id,
                              tabLocation as TabLocation,
                              index(),
                              newPanelKey,
                            );
                          }
                        } else if (props.orientation === "vertical") {
                          if (
                            tabLocation === "bottomSplitter" ||
                            tabLocation === "topSplitter"
                          ) {
                            const newSplit = splitTab(
                              tabLocation,
                              index(),
                              panels,
                              newPanelKey,
                            );
                            setPanels(newSplit);
                          } else {
                            createNestedPanel(
                              "horizontal",
                              panel.id,
                              tabLocation as TabLocation,
                              index(),
                              newPanelKey,
                            );
                          }
                        }
                      }}
                      onDeletePanel={() => {
                        if (panels.length > 1) {
                          setPanels((prev) => {
                            const mergeIndex =
                              index() === 0 ? index() + 1 : index() - 1;
                            const mergeSize = prev.map((prevPanel, i) => {
                              if (mergeIndex === i) {
                                return {
                                  ...prevPanel,
                                  size: prevPanel.size + prev[index()].size,
                                };
                              } else {
                                return prevPanel;
                              }
                            });
                            const newContext = mergeSize.filter(
                              (_, i) => i !== index(),
                            );
                            return newContext;
                          });
                        }
                        props.onChangeParentPanel?.();
                      }}
                    >
                      {props.children}
                    </PanelLayoutProvider>
                  }
                >
                  <PanelGroup
                    panelStoreKey={props.panelStoreKey}
                    panels={panel.childPanel!.panelContexts ?? []}
                    orientation={panel.childPanel!.orientation}
                    onChangeParentPanel={() => {
                      if (
                        panels.some(
                          (panel) =>
                            panel.childPanel &&
                            panel.childPanel.panelContexts.length === 1,
                        )
                      ) {
                        setPanels((prev) => {
                          const newContext = prev.map((prevPanel) => {
                            if (
                              prevPanel.childPanel &&
                              prevPanel.childPanel.panelContexts.length === 1
                            ) {
                              return {
                                id: prevPanel.childPanel.panelContexts[0].id,
                                size: prevPanel.size,
                                childPanel:
                                  prevPanel.childPanel.panelContexts[0]
                                    .childPanel,
                              };
                            }
                            return prevPanel;
                          });
                          return newContext;
                        });
                      }
                      props.onChangeParentPanel?.();
                    }}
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
