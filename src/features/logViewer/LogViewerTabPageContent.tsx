import { trackStore } from "@solid-primitives/deep";
import {
  createEffect,
  createSignal,
  For,
  onMount,
  Show,
  useContext,
} from "solid-js";
import { createStore } from "solid-js/store";
import { Plot } from "./Plot/Plot";
import { PlotContext } from "./Plot/PlotTypes";
import { IconButton } from "~/components/ui/icon-button";
import {
  IconFileDownload,
  IconFold,
  IconRestore,
  IconGridDots,
  IconSeparatorHorizontal,
} from "@tabler/icons-solidjs";
import { Stack } from "styled-system/jsx";
import { Text } from "~/components/ui/text";
import * as Checkbox from "~/components/ui/checkbox";
import { Tooltip } from "~/components/ui/tooltip";
import { tabStore } from "~/stores/layout/layout";
import { on } from "solid-js";
import { LegendStroke } from "./Plot/PlotTypes";
import { TabPageContext } from "~/components/workspace/Tab/TabList";
import { CreateToasterReturn } from "@ark-ui/solid";
import { FileHandler } from "../../services/FileHandler";
import { createDraggable } from "@neodrag/solid";
import { css } from "styled-system/css";
import { Portal } from "solid-js/web";
import * as Editable from "~/components/ui/editable";
import { Spinner } from "~/components/ui/spinner";
import { TabContext } from "~/components/workspace/Tab/TabTypes";
import { toUnixSeconds } from "./Plot/TimeFormat";
import {
  deleteTabWithUuid,
  getTabContextWithUuid,
} from "~/stores/layout/layout-dao";

export type ErrorMessage = {
  title: string;
  description: string;
  type: string;
};

export type LogViewerTabPageContentProps = {
  key: string;
  tabId: string;
  toaster: CreateToasterReturn;
};

export type LogViewerTabPage = {
  filePath?: string;
  plotNames?: string[];
  plotSplitIndex?: number[][];
  plotContext?: PlotContext[];
  plotXScale?: [number, number];
  plotYScales?: { min: number; max: number }[];
  legendPanelWidthPx?: number;
  legendShrink?: boolean;
};

// A custom tab page component for the Log viewer page.
export function LogViewerTabPageContent() {
  const tabPageProps = useContext(TabPageContext);
  if (!tabPageProps) return;
  if (!tabStore.get(tabPageProps.key)) return;

  const [render, setRender] = createSignal<boolean>(false);

  const { getTabContext, getTabContextSnapshot, getTabInfo, setTabContext } =
    getTabContextWithUuid(
      tabPageProps.key,
      tabPageProps.tabId,
      "logViewerTabPage",
    );

  const addNewTab = (newFilePath: string) => {
    const tabCtxLength = tabStore.get(tabPageProps.key)![0].tabContext.length;
    const setTabCtx = tabStore.get(tabPageProps.key)![1];
    const newTabID = crypto.randomUUID();
    const newTab: TabContext = {
      tab: {
        id: newTabID,
        tabName: newFilePath
          .replaceAll("\\", "/")
          .match(/[^?!//]+$/!)!
          .toString()
          .slice(0, -4) as string,
      },
      tabPage: {
        logViewerTabPage: {
          filePath: newFilePath,
        },
        configTabPage: null,
        loggingTabPage: null,
      },
    };
    setTimeout(() => {
      setTabCtx("tabContext", tabCtxLength, newTab);
      setTabCtx("focusedTab", newTabID);
    }, 200);
  };

  const [plots, setPlots] = createStore<PlotContext[]>(
    getTabContextSnapshot().plotContext ?? [{} as PlotContext],
  );

  const [splitIndex, setSplitIndex] = createSignal([] as number[][]);
  const [mergePlotIndexes, setMergePlotIndexes] = createSignal<number[]>([]);

  createEffect(
    on(
      () => splitIndex(),
      (newSplit) => {
        setTabContext("plotSplitIndex", newSplit);
      },
      { defer: true },
    ),
  );

  const [plotYScales, setPlotYScales] = createSignal<
    { min: number; max: number }[]
  >([]);

  createEffect(
    on(
      () => plotYScales(),
      (newYScale) => {
        setTabContext("plotYScales", newYScale);
      },
      { defer: true },
    ),
  );

  const [plotNames, setPlotNames] = createStore([] as string[]);
  createEffect(
    on(
      () => trackStore(plotNames),
      (plotNames) => {
        setTabContext("plotNames", plotNames);
      },
      { defer: true },
    ),
  );

  const [enumMappings, setEnumMappings] = createSignal<Map<
    string,
    Map<number, string>
  > | null>(null);

  onMount(async () => {
    await prepareCsvFile();

    // Seed local state from a copy; see getTabContextSnapshot.
    const saved = getTabContextSnapshot();

    if (saved.plotContext) {
      setPlots(saved.plotContext);
    }

    if (typeof saved.plotSplitIndex !== "undefined") {
      setSplitIndex(saved.plotSplitIndex);
    }

    if (typeof saved.plotYScales !== "undefined") {
      setPlotYScales(saved.plotYScales);
    }

    if (typeof saved.plotNames !== "undefined") {
      setPlotNames(saved.plotNames);
    }

    if (splitIndex().length === 0 || splitIndex().length > header().length) {
      const indexArray = Array.from(
        { length: header().length },
        (_, index) => index,
      );
      setSplitIndex([indexArray]);
    }

    if (plotYScales().length === 0) {
      const newYScales: { min: number; max: number }[] = Array.from(
        { length: splitIndex().length },
        () => {
          return { min: 0, max: 0 };
        },
      );
      setPlotYScales(newYScales);
    }

    if (plotNames.length <= 0) {
      const newNames = Array.from(
        { length: splitIndex().length },
        (_, i) => `Graph ${i + 1}`,
      );
      setPlotNames(newNames);
    }
    setRender(true);
  });

  const [header, setHeader] = createSignal<string[]>([]);
  const [series, setSeries] = createSignal<number[][]>([]);
  const [timestamp, setTimestamp] = createSignal<number[]>();

  const prepareCsvFile = async () => {
    try {
      const csvFile = await fileHandler.readCsvFile(getTabContext().filePath!);
      let header = csvFile.header;
      let series = csvFile.series;
      if (csvFile.header.includes("timestamp")) {
        const findTimeStamp = csvFile.header.findIndex(
          (str) => str === "timestamp",
        );
        setTimestamp(toUnixSeconds(series[findTimeStamp]));
        header = header.filter((_, i) => i !== findTimeStamp);
        series = series.filter((_, i) => i !== findTimeStamp);
      }
      setHeader(header);
      setSeries(series);

      if (csvFile.enumSeriesMap) {
        setEnumMappings(csvFile.enumSeriesMap);
      }
    } catch (e) {
      tabPageProps.toaster.create({
        title: "Invalid File",
        description: e ? e.toString() : "The file is invalid.",
        type: "error",
      });
      deleteTabWithUuid(tabPageProps.key, tabPageProps.tabId);
    }
  };

  function resetChart() {
    const indexArray = Array.from(
      { length: header().length },
      (_, index) => index,
    );
    setSplitIndex([indexArray]);
  }

  function splitPlot(plot_index: number) {
    const nonSelectSeries = plots[plot_index].selected.reduce(
      (filtered: number[], selected, index) => {
        if (!selected) {
          filtered.push(splitIndex()[plot_index][index]);
        }
        return filtered;
      },
      [],
    );
    const selectSeries = plots[plot_index].selected.reduce(
      (filtered: number[], selected, index) => {
        if (selected) {
          filtered.push(splitIndex()[plot_index][index]);
        }
        return filtered;
      },
      [],
    );

    setSplitIndex((prev) => {
      const updated = [...prev];
      updated.splice(plot_index, 1, nonSelectSeries, selectSeries);
      return updated;
    });

    setPlotYScales((prev) => {
      const newUpdate = [
        ...prev.slice(0, plot_index + 1),
        { min: 0, max: 0 },
        ...prev.slice(plot_index + 1, prev.length),
      ];
      return newUpdate;
    });

    setPlotNames((prev) => {
      const newUpdate = [
        ...prev.slice(0, plot_index + 1),
        `Graph ${prev.length + 1}`,
        ...prev.slice(plot_index + 1, prev.length),
      ];
      return newUpdate;
    });
  }

  function mergePlot(plot_indexes: number[]) {
    const prevPlot = [...splitIndex()];
    let mergePlot: number[] = [];

    const prevYRange = [...plotYScales()];
    let mergeYRange: { min: number; max: number } = prevYRange[plot_indexes[0]];

    const prevName = [...plotNames];
    const mergeNames = prevName[plot_indexes[0]];

    let smallestIndex = plot_indexes[0];
    plot_indexes.forEach((plot_index) => {
      mergePlot = [...mergePlot, ...prevPlot[plot_index]];
      mergeYRange = {
        min: Math.max(mergeYRange.min, prevYRange[plot_index].min),
        max: Math.min(mergeYRange.max, prevYRange[plot_index].max),
      };
      smallestIndex = Math.min(smallestIndex, plot_index);
    });

    const newSplitIndex = prevPlot.filter(
      (_, index) => !plot_indexes.includes(index),
    );

    const updatePlot = [
      ...newSplitIndex.slice(0, smallestIndex),
      mergePlot,
      ...newSplitIndex.slice(smallestIndex, newSplitIndex.length),
    ];
    setSplitIndex(updatePlot);

    const newYRange = prevYRange.filter(
      (_, index) => !plot_indexes.includes(index),
    );
    const updateYRange = [
      ...newYRange.slice(0, smallestIndex),
      mergeYRange,
      ...newYRange.slice(smallestIndex, newYRange.length),
    ];
    setPlotYScales(updateYRange);

    const newNames = prevName.filter(
      (_, index) => !plot_indexes.includes(index),
    );
    const updateNames = [
      ...newNames.slice(0, smallestIndex),
      mergeNames,
      ...newNames.slice(smallestIndex, newNames.length),
    ];
    setPlotNames(updateNames);
  }

  const allSelected = (index: number) => {
    trackStore(plots[index].selected);
    return plots[index].selected.every((b) => b);
  };
  const allNotSelected = (index: number) => {
    trackStore(plots[index].selected);
    return plots[index].selected.every((b) => !b);
  };

  const [legendPanelWidthPx, setLegendPanelWidthPxSignal] = createSignal<
    number | null
  >(getTabContext().legendPanelWidthPx ?? null);

  createEffect(
    on(
      () => legendPanelWidthPx(),
      (newWidth) => {
        setTabContext("legendPanelWidthPx", newWidth ?? undefined);
      },
      { defer: true },
    ),
  );

  const [isLegendShrink, setIsLegendShrink] = createSignal<boolean>(
    getTabContext().legendShrink ?? false,
  );

  createEffect(
    on(
      () => isLegendShrink(),
      (newStatus) => {
        setTabContext("legendShrink", newStatus);
      },
      { defer: true },
    ),
  );

  const [prevSplitIndex, setPrevSplitIndex] = createSignal<number[][]>(
    [] as number[][],
  );

  createEffect(
    on(
      () => splitIndex(),
      () => {
        if (plots.length === 0) {
          setPlots([{} as PlotContext]);
          return;
        }

        if (plots.length === splitIndex().length) return;
        const prevPlot: Map<
          number,
          { color: string; style: LegendStroke; visible: boolean }
        > = new Map();
        prevSplitIndex().forEach((nums, index) => {
          nums.forEach((num, i) => {
            prevPlot.set(num, {
              color: plots[index].color[i],
              style: plots[index].style[i],
              visible: plots[index].visible[i],
            });
          });
        });

        const updatePlot = splitIndex().map((nums) => {
          return {
            color: nums.map((num) => prevPlot.get(num)!.color),
            style: nums.map((num) => prevPlot.get(num)!.style),
            visible: nums.map((num) => prevPlot.get(num)!.visible),
          } as PlotContext;
        });

        setPlots(updatePlot);
      },
      { defer: true },
    ),
  );

  async function saveCsvFile(
    path: string,
    header: string[],
    series: number[][],
    xMin: number,
    xMax: number,
    enumMappings?: Map<string, Map<number, string>>,
  ) {
    const parseSeries = series.map((series) => series.slice(xMin, xMax));
    await fileHandler.writeCsvFile(path, {
      header: header,
      series: parseSeries,
      enumSeriesMap: enumMappings,
    });
  }

  const fileHandler = new FileHandler();

  const [dragging, setDragging] = createSignal<number | null>(null);

  //@ts-ignore This is need for using neo-drag dependency.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { draggable: dragOptions } = createDraggable();
  let scrollContainer: HTMLDivElement | undefined;

  const [dragOverIndex, setDragOverIndex] = createSignal<number | null>(null);

  const reorderPlots = (fromIndex: number, nextIndex: number | null) => {
    if (typeof nextIndex === "number" && fromIndex !== nextIndex) {
      const updatedItems = splitIndex().slice();
      updatedItems.splice(nextIndex, 0, ...updatedItems.splice(fromIndex, 1));
      setSplitIndex(updatedItems);

      //plotYscalses
      const updatedPlotYScales = plotYScales().slice();
      updatedPlotYScales.splice(
        nextIndex,
        0,
        ...updatedPlotYScales.splice(fromIndex, 1),
      );
      setPlotYScales(updatedPlotYScales);

      // plotContext
      const updatePlotContexts = plots.slice();
      updatePlotContexts.splice(
        nextIndex,
        0,
        ...updatePlotContexts.splice(fromIndex, 1),
      );
      setPlots(updatePlotContexts);

      // plotNames
      const updatePlotNames = plotNames.slice();
      updatePlotNames.splice(
        nextIndex,
        0,
        ...updatePlotNames.splice(fromIndex, 1),
      );
      setPlotNames(updatePlotNames);
    }
  };

  const divId = crypto.randomUUID();
  const [overlayTop, setOverlayTop] = createSignal<number | null>(null);
  const [overlayBottom, setOverlayBottom] = createSignal<number | null>(null);

  const [clientX, setClientX] = createSignal<number | null>(null);
  const [clientY, setClientY] = createSignal<number | null>(null);

  const dragOverScroll = (
    offsetY: number,
    clientX: number,
    scrollContainer: HTMLDivElement | undefined,
  ) => {
    if (!scrollContainer) return;
    const clientRef = scrollContainer.getBoundingClientRect();
    if (clientRef.left > clientX || clientX > clientRef.right) return;
    const movement = offsetY;
    scrollContainer.scrollTo({ top: movement });
  };

  const plotToolBoxWidth = "13.5rem";
  const tablist = document.querySelector(`[data-part = "list"]`);

  return (
    <>
      <div
        style={{
          width: "100%",
          height: `100%`,
          "overflow-y": "auto",
          "overflow-x": "hidden",
          "scrollbar-width":
            typeof dragging() === "number" ? "none" : undefined,
        }}
        ref={scrollContainer}
      >
        <Show
          when={render()}
          fallback={
            <div
              style={{
                display: "flex",
                "flex-direction": "column",
                "align-items": "center",
                "justify-content": "center",
                width: "100%",
                height: "100%",
              }}
            >
              <Spinner
                display="flex"
                justifySelf={"center"}
                justifyItems={"center"}
                size="xl"
                borderLeftColor={"bg.muted"}
                borderBottomColor={"bg.muted"}
                borderRightColor={"fg.muted"}
                borderTopColor={"fg.muted"}
                borderWidth={"5px"}
              />
              <Text
                marginTop="1em"
                textStyle="lg"
                fontWeight={"bold"}
                maxWidth="50%"
                textAlign="center"
              >{`Open "${getTabContext().filePath}"`}</Text>
              <Text
                display="flex"
                justifySelf={"center"}
                marginTop="0.5em"
                textStyle="md"
              >{`Your file will be opened...`}</Text>
            </div>
          }
        >
          <For each={getTabContext().plotSplitIndex}>
            {(item, index) => {
              // Header and items need not be derived state, as they will not
              // change within a plot.
              const currentHeader = item.map((i) => header()![i]);
              const currentItems = item.map((i) => series()![i]);

              // Current ID must be derived state as index can change based on
              // added/merged plots.
              const currentID = () => tabPageProps.tabId + index();

              const [toolBoxRef, setToolBoxRef] = createSignal<
                HTMLDivElement | undefined
              >(undefined);
              const [legendPanelMinWidth, setLegendPanelMinWidth] =
                createSignal<number>(0);
              const [showPlot, setShowPlot] = createSignal<boolean>(false);
              createEffect(
                on(
                  () => toolBoxRef(),
                  () => {
                    if (toolBoxRef() !== undefined) {
                      const toolBoxLeft =
                        toolBoxRef()!.getBoundingClientRect().x;

                      const div = document.getElementById(
                        `${divId}:${index()}`,
                      );
                      const legendPanelMinWidth =
                        div!.getBoundingClientRect().right - toolBoxLeft + 15;
                      setLegendPanelMinWidth(legendPanelMinWidth);
                      setShowPlot(true);
                    }
                  },
                ),
              );

              return (
                <div
                  id={`${divId}:${index()}`}
                  class={css({ background: "bg.default" })}
                  style={{
                    height: `calc(100% / ${splitIndex().length})`,
                    width: "100%",
                    "min-height": "20rem",
                    opacity: dragging() === index() ? "0" : "1",
                    "padding-top": "0.5em",
                  }}
                  use:dragOptions={{
                    handle: ".handle",
                    bounds: "parent",
                    onDragStart: () => {
                      setDragging(index());
                    },
                    onDrag: (data) => {
                      dragOverScroll(
                        data.event.clientY,
                        data.event.clientX,
                        scrollContainer,
                      );
                      setClientX(data.event.clientX);

                      const clientY = data.event.clientY;
                      setClientY(clientY);
                      let dragIndex: number | null = null;

                      for (let num = 0; num < splitIndex().length; num++) {
                        if (
                          typeof dragging() === "number" &&
                          dragging() !== num
                        ) {
                          const plotId = `${divId}:${num}`;
                          const element = document.getElementById(plotId);
                          if (element) {
                            const clientRec = element.getBoundingClientRect();
                            if (
                              clientRec.left > data.event.clientX ||
                              data.event.clientX > clientRec.right
                            )
                              break;
                            const top = clientRec.top;
                            const bottom = clientRec.bottom;
                            if (top < clientY && clientY < bottom) {
                              const tabListHeight =
                                tablist!.getBoundingClientRect().height;
                              setOverlayTop(clientRec.top - tabListHeight);
                              setOverlayBottom(
                                clientRec.bottom - tabListHeight,
                              );
                              dragIndex = num;
                              break;
                            }
                          }
                        }
                      }
                      setDragOverIndex(dragIndex);
                    },
                    onDragEnd: () => {
                      setTimeout(() => {
                        setRender(false);
                        const dragOver = dragOverIndex();
                        reorderPlots(index(), dragOverIndex());
                        setDragging(null);
                        setDragOverIndex(null);
                        setRender(true);
                        if (scrollContainer) {
                          const plotId = `${divId}:${dragOver}`;
                          const element = document.getElementById(plotId);
                          if (element) {
                            const top = element.getBoundingClientRect().y;

                            scrollContainer.scrollTo({
                              top: top - scrollContainer.offsetTop,
                            });
                          }
                        }

                        setOverlayBottom(null);
                        setOverlayTop(null);

                        setClientX(null);
                        setClientY(null);
                      }, 200);
                    },
                  }}
                >
                  <Stack
                    direction="row"
                    width="100%"
                    padding={"0 1.5em 0em 1.5em"}
                    style={{ overflow: "hidden" }}
                    height="3em"
                    gap="0.25em"
                    alignItems={"center"}
                  >
                    <Stack
                      direction="row"
                      width={`calc(100% - ${plotToolBoxWidth})`}
                    >
                      <Show when={index() === 0}>
                        <Tooltip content="Reset">
                          <IconButton
                            variant="outline"
                            disabled={splitIndex().length <= 1}
                            onclick={() => {
                              setPrevSplitIndex(splitIndex());
                              resetChart();
                              setMergePlotIndexes([]);
                            }}
                            size="sm"
                          >
                            <IconRestore />
                          </IconButton>
                        </Tooltip>
                      </Show>
                      <Show when={splitIndex().length > 1}>
                        <Tooltip content={"Reorder Graph"}>
                          <IconButton
                            variant={"outline"}
                            class="handle"
                            size="sm"
                            marginTop="0.4em"
                            cursor="grab"
                          >
                            <IconGridDots />
                          </IconButton>
                        </Tooltip>
                      </Show>
                    </Stack>
                    <div
                      ref={setToolBoxRef}
                      style={{
                        display: "flex",
                        "align-items": "center",
                        gap: "0.05rem",
                        width: plotToolBoxWidth,
                      }}
                    >
                      <Checkbox.Root
                        checked={mergePlotIndexes().indexOf(index()) !== -1}
                        onCheckedChange={(checkBoxState) => {
                          if (checkBoxState.checked === true) {
                            setMergePlotIndexes((prev) => {
                              return [...prev, index()];
                            });
                          } else {
                            setMergePlotIndexes((prev) => {
                              return prev.filter(
                                (graphIndex) => graphIndex !== index(),
                              );
                            });
                          }
                        }}
                      >
                        <Checkbox.HiddenInput />
                        <Checkbox.Control>
                          <Checkbox.Indicator />
                        </Checkbox.Control>
                      </Checkbox.Root>

                      <Editable.Root
                        height="2em"
                        width="5.5em"
                        value={plotNames[index()]}
                        onValueChange={(details) =>
                          setPlotNames(index(), details.value)
                        }
                        fontWeight="bold"
                        style={{
                          display: "block",
                          "text-overflow": "ellipsis",
                          "white-space": "none",
                          overflow: "hidden",
                        }}
                      >
                        <Editable.Area>
                          <Editable.Input
                            width={"100%"}
                            style={{ padding: "0.2rem" }}
                          />
                          <Editable.Preview
                            style={{
                              display: "block",
                              "text-overflow": "ellipsis",
                              "white-space": "none",
                              overflow: "hidden",
                              padding: "0.2rem",
                            }}
                          />
                        </Editable.Area>
                      </Editable.Root>
                      <Tooltip content="Merge">
                        <IconButton
                          onClick={() => {
                            setPrevSplitIndex(splitIndex());
                            mergePlot(mergePlotIndexes());
                            setMergePlotIndexes([]);
                          }}
                          disabled={
                            mergePlotIndexes().length < 2 ||
                            mergePlotIndexes().indexOf(index()) === -1
                          }
                          size="xs"
                        >
                          <IconFold />
                        </IconButton>
                      </Tooltip>
                      <Tooltip content="Split">
                        <IconButton
                          size="xs"
                          onClick={() => {
                            setPrevSplitIndex(splitIndex());
                            splitPlot(index());
                            setMergePlotIndexes([]);
                          }}
                          disabled={
                            currentHeader.length <= 1 ||
                            !plots[index()] ||
                            !plots[index()].selected ||
                            allSelected(index()) ||
                            allNotSelected(index())
                          }
                        >
                          <IconSeparatorHorizontal />
                        </IconButton>
                      </Tooltip>
                      <Tooltip content="Save">
                        <IconButton
                          size="xs"
                          variant={"outline"}
                          onClick={async () => {
                            const visible = plots[index()].visible;
                            if (!visible.includes(true)) {
                              tabPageProps!.toaster.create({
                                title: "Invalid Legend",
                                description: "There is no visible legends.",
                                type: "error",
                              });
                              return;
                            }
                            const visibleHeader = currentHeader.filter(
                              (_, i) => visible[i],
                            );
                            const visibleSeries = currentItems.filter(
                              (_, i) => visible[i],
                            );

                            const currentXScale = getTabContext().plotXScale;
                            if (!currentXScale) return;
                            const xMin = Math.floor(currentXScale[0]);
                            const xMax = Math.floor(currentXScale[1]);
                            if (xMax - xMin < 1) {
                              tabPageProps!.toaster.create({
                                title: "Invalid Range",
                                description:
                                  "The x-axis doesn't have enough range.",
                                type: "error",
                              });
                              return;
                            }

                            const path = await fileHandler.saveFileDialog(
                              "csv",
                              getTabContext().filePath!,
                              getTabInfo().tabName!,
                            );
                            if (path) {
                              await saveCsvFile(
                                path,
                                visibleHeader.filter(
                                  (header) => !header.includes("acceleration"),
                                ),
                                visibleSeries.filter(
                                  (_, seriesIndex) =>
                                    !visibleHeader[seriesIndex].includes(
                                      "acceleration",
                                    ),
                                ),
                                xMin,
                                xMax,
                                enumMappings() ? enumMappings()! : undefined,
                              );
                              tabPageProps!.toaster.create({
                                title: "Saved File Successfully",
                                description: "The file is saved.",
                                type: "success",
                                action:
                                  path !== getTabContext().filePath!
                                    ? {
                                        label: path,
                                        onClick: () => {
                                          addNewTab(path);
                                        },
                                      }
                                    : undefined,
                              });
                            }
                            if (path === getTabContext().filePath!) {
                              setRender(false);
                              setTimeout(async () => {
                                await prepareCsvFile();
                              }, 200);
                            }
                          }}
                        >
                          <IconFileDownload />
                        </IconButton>
                      </Tooltip>
                    </div>
                  </Stack>
                  <Show when={showPlot()}>
                    <Plot
                      id={currentID()}
                      group={tabPageProps.tabId}
                      timestamp={timestamp()}
                      legendPanelMinWidth={legendPanelMinWidth()}
                      header={currentHeader}
                      series={currentItems}
                      context={plots[index()]}
                      enumMapping={enumMappings() ? enumMappings()! : undefined}
                      legendPanelWidthPx={legendPanelWidthPx() ?? undefined}
                      onLegendPanelWidthPx={(widthPx) => {
                        setLegendPanelWidthPxSignal(widthPx);
                      }}
                      onContextChange={(ctx) => {
                        if (
                          JSON.stringify(ctx) !== JSON.stringify(plots[index()])
                        ) {
                          setPlots(index(), ctx);
                        }
                      }}
                      xScale={getTabContext().plotXScale}
                      onXScaleChange={(xRange) => {
                        setTabContext("plotXScale", xRange);
                      }}
                      yScale={
                        plotYScales() && plotYScales()[index()]
                          ? plotYScales()[index()]
                          : undefined
                      }
                      onYScaleChange={(yRange) => {
                        const yScales = plotYScales();
                        const currentYScale = yScales[index()];
                        if (isNaN(yRange.min) || isNaN(yRange.max)) return;
                        if (
                          currentYScale.max !== yRange.max ||
                          currentYScale.min !== yRange.min
                        ) {
                          setPlotYScales((prev) => {
                            const update = prev.map((prevRange, i) => {
                              if (i === index()) {
                                return yRange;
                              } else {
                                return prevRange;
                              }
                            });
                            return update;
                          });
                        }
                      }}
                      legendShrink={isLegendShrink()}
                      onLegendShrinkChange={(newState) => {
                        setIsLegendShrink(newState);
                      }}
                      style={{
                        width: "100%",
                        height: `calc(100% - 4em)`,
                        "min-height": "17em",
                      }}
                    />
                  </Show>
                </div>
              );
            }}
          </For>
        </Show>
      </div>
      <Show when={typeof dragOverIndex() === "number"}>
        <Stack
          background={"fg.default"}
          opacity={"0.1"}
          style={{
            position: "absolute",
            top: `max(${overlayTop()}px, ${tablist!.getBoundingClientRect().height}px)`,
            width: `${document.getElementById(`${divId}:${dragOverIndex()}`)!.offsetWidth}px`,
            left: `${document.getElementById(`${divId}:${dragOverIndex()}`)!.offsetLeft}px`,
            height: `calc(${overlayBottom()!}px - max(${overlayTop()}px, 3rem)) `,
          }}
        />
      </Show>

      <Show when={typeof dragging() === "number"}>
        <Portal>
          <Stack
            background={"gray.1"}
            borderRadius={"0.2em"}
            style={{
              position: "absolute",
              top: `${clientY()}px`,
              width: "max-content",
              left: `${clientX()}px`,
              height: `min-content`,
              padding: "0.5em",
              "border-width": "1px",
            }}
          >
            <Text textStyle="xs" fontWeight={"bold"}>
              {plotNames[dragging()!]}
            </Text>
          </Stack>
        </Portal>
      </Show>
    </>
  );
}
