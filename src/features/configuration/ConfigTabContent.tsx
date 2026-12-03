import {
  IconChevronRight,
  IconDeviceFloppy,
  IconFileImport,
  IconListDetailsFilled,
  IconRuler2,
  IconRuler2Off,
  IconTableFilled,
} from "@tabler/icons-solidjs";
import {
  createEffect,
  createSignal,
  For,
  on,
  Show,
  useContext,
} from "solid-js";
import { Stack } from "styled-system/jsx";
import { TabPageContext } from "~/components/workspace/Tab/TabList";
import { Text } from "~/components/ui/text";
import { Tooltip } from "~/components/ui/tooltip";
import { tabStore } from "~/stores/layout/layout";
import {
  recentConfigFilePaths,
  setRecentConfigFilePaths,
} from "~/stores/recent-file-paths";
import {
  ConfigForm,
  LinkStates,
  GainLockStates,
} from "./ConfigForm/ConfigForm";
import { FileHandler } from "../../services/FileHandler";
import { AccordionStates } from "./ConfigForm/ConfigForm";
import JSON5 from "json5";
import { Spinner } from "~/components/ui/spinner";
import { IconButton } from "~/components/ui/icon-button";
import { toaster } from "~/components/ui/toast.tsx";
import * as Menu from "~/components/ui/menu";
import { ConfigType } from "src-tauri/generated/config/ConfigType";
import { css } from "styled-system/css";
import { getConfigFromPort, saveConfigToPort } from "~/services/PortService";
import { Portal } from "solid-js/web";
import { generateTreeCollection, TreeView } from "~/components/TreeView";
import { GetFromPortButton } from "./ConfigForm/GetFromPortButton";
import { SaveToPort } from "./ConfigForm/SaveToPort";
import { DriverStatus } from "./ConfigForm/DriverStatus";
import { portCommands } from "~/stores/ports";
import {
  configDescription,
  configFormFileFormat,
  configTabForm,
} from "~/stores/config-format";
import { PortConnectButton } from "~/components/workspace/port-connect-button/PortConnectButton";
import { getTabContextWithUuid } from "~/stores/layout/layout-dao";

export type ConfigTabPage = {
  filePath?: string;
  portId?: string;
  configForm?: ConfigType;
  focusedTab?: string;
  configAccordionStatuses?: AccordionStates;
  configLinkedStatuses?: LinkStates;
  configGainLockStatuses?: GainLockStates;
  formName?: string;
  formOverflowY?: Map<string, number>;
  originalFile?: ConfigType;
  changeUnit?: boolean;
  showTreeView?: boolean;
  treeViewExpandedValue?: string[];
  showDriverStatus?: boolean;
};

// A custom tab page component for the configuration page.
export function ConfigTabContent() {
  const configTabProps = useContext(TabPageContext);
  if (!configTabProps) return;
  if (!tabStore.get(configTabProps.key)) return;

  const { getTabContext, getTabInfo, setTabContext, setTabInfo } =
    getTabContextWithUuid(
      configTabProps.key,
      configTabProps.tabId,
      "configTabPage",
    );

  const [render, setRender] = createSignal<boolean>(true);

  const fileHandler = new FileHandler();

  function setFormData(data: ConfigType, path: string) {
    setTabContext("configForm", data);
    setTabContext("filePath", path);
    setTabInfo("tabName", path.split("/").pop()!);
    setRecentConfigFilePaths((prev) => {
      const newRecentFiles = prev.filter(
        (prevFilePath) => prevFilePath !== path,
      );
      return [path, ...newRecentFiles];
    });
    setTabContext("originalFile", JSON5.parse(JSON5.stringify(data)));
  }

  let scrollContainer: HTMLDivElement | undefined;
  const scrollToWrongField = (scrollContainer: HTMLDivElement) => {
    const top = Array.from(
      document.querySelectorAll(`[data-name*="config_field_error"]`),
    )[0].parentElement?.offsetTop;

    if (top) {
      const one_rem = parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      );
      scrollContainer.scrollTo({
        top: top - scrollContainer.offsetTop - one_rem,
      });
    }
  };

  createEffect(
    on(
      () => getTabContext().portId,
      (portId) => {
        if (Array.from(portCommands.values()).length > 0) {
          Array.from(portCommands.values()).forEach((command) => {
            if (command.port !== portId) {
              command.child.kill();
              portCommands.delete(command.child.pid);
            }
          });
        }
      },
      { defer: true },
    ),
  );

  const topBarHeight = "2rem";

  const saveAsFile = async () => {
    try {
      const path = await fileHandler.saveFileDialog(
        "json5",
        getTabContext().filePath ?? "",
      );
      await fileHandler.writeFile(
        path,
        getTabContext().configForm!,
        configFormFileFormat(),
      );
      if (getTabContext().filePath && getTabContext().filePath === path) {
        setRender(false);
        setTabContext(
          "originalFile",
          structuredClone(getTabContext().configForm),
        );
        setRender(true);
      }
    } catch (e) {
      toaster.create({
        title: "Invalid File",
        description: `${e}`,
        type: "error",
      });
      return;
    }
  };

  const saveToPort = async (portId: string) => {
    if (
      scrollContainer &&
      document.querySelectorAll(`[data-name*="config_field_error"]`).length > 0
    ) {
      scrollToWrongField(scrollContainer);
      toaster.create({
        title: "Invalid File",
        description: "The file is invalid.",
        type: "error",
      });
      return;
    }

    try {
      await saveConfigToPort(getTabContext().configForm!, portId);
      if (getTabContext().portId && getTabContext().portId === portId) {
        setTabContext(
          "originalFile",
          JSON5.parse(JSON5.stringify(getTabContext().configForm)),
        );
      }
      toaster.create({
        title: "Communication Success",
        description: "Configuration saved to port successfully.",
        type: "success",
      });
    } catch (error) {
      toaster.create({
        title: "Communication Error",
        description: error as string,
        type: "error",
      });
      return;
    }
  };

  const getConfigFromFile = async (path: string) => {
    try {
      setRender(false);
      const file = (await fileHandler.readFile(
        path,
        configFormFileFormat(),
      )) as ConfigType;
      setFormData(file!, path);
      setRender(true);
      setTabContext("portId", "");
    } catch {
      toaster.create({
        title: "Invalid File Path",
        description: "The file path is invalid.",
        type: "error",
      });
      setRecentConfigFilePaths((prev) => {
        const newRecentFiles = prev.filter(
          (prevFilePath) => prevFilePath !== path,
        );
        return newRecentFiles;
      });
      setRender(true);
      return;
    }
  };

  const getFromPort = async (portId: string) => {
    try {
      setRender(false);
      const config = await getConfigFromPort(portId);
      setTabContext("configForm", config);
      setTabContext("filePath", "");
      setTabInfo("tabName", portId);
      setTabContext("originalFile", structuredClone(config));
      setRender(true);
      setTabContext("portId", portId);
    } catch {
      toaster.create({
        title: "Invalid File Path",
        description: "The file path is invalid.",
        type: "error",
      });
      setRender(true);
      return;
    }
  };

  return (
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
      }}
    >
      <Show when={getTabContext().showTreeView}>
        <div style={{ width: "16rem", height: "100%" }}>
          <TreeView
            expandedValue={getTabContext().treeViewExpandedValue}
            onExpandedChange={(e) => {
              setTabContext("treeViewExpandedValue", e.expandedValue);
            }}
            focusedValue={getTabContext().focusedTab}
            onFocusChange={(e) => {
              if (e.focusedValue) {
                setTabContext("focusedTab", e.focusedValue);
              }
            }}
            collection={generateTreeCollection(configTabForm(), "")}
          />
        </div>
      </Show>
      <div
        id={configTabProps.key}
        style={{
          height: "100%",
          width: getTabContext().showTreeView ? `calc(100% - 16rem)` : `100%`,
          "min-width": "35rem",
        }}
        class={css({ borderColor: "gray.5" })}
      >
        <Stack
          width="100%"
          height={topBarHeight}
          gap="0"
          background={"gray.2"}
          display={"grid"}
          gridTemplateColumns={`minmax(0, 1fr) repeat(7, 2rem)`}
        >
          <Text
            fontSize="sm"
            display="flex"
            gap="0.2rem"
            alignItems="center"
            margin="0"
            textAlign="center"
            fontFamily="body"
            fontWeight="bold"
          >
            <Tooltip
              content={
                getTabContext().showTreeView
                  ? "Close left dock"
                  : "Open left dock"
              }
            >
              <IconButton
                size="xs"
                variant={"plain"}
                color={getTabContext().showTreeView ? "accent.9" : "fg.subtle"}
                onClick={() =>
                  setTabContext("showTreeView", !getTabContext().showTreeView)
                }
              >
                <IconListDetailsFilled />
              </IconButton>
            </Tooltip>
            {getTabContext()
              .focusedTab?.replaceAll("/", " > ")
              .replaceAll(`$`, " > ")
              .replace(/\d+/g, (match) => {
                return `axis ${Number(match) + 1}`;
              })}
          </Text>

          <Show when={Object.entries(configDescription()).length > 0}>
            <Tooltip content="Change length and weight units">
              <IconButton
                size={"xs"}
                variant={"plain"}
                onClick={() =>
                  setTabContext("changeUnit", !getTabContext().changeUnit)
                }
              >
                <Show
                  when={getTabContext().changeUnit}
                  fallback={<IconRuler2Off />}
                >
                  <IconRuler2 />
                </Show>
              </IconButton>
            </Tooltip>
          </Show>
          {/*Open file button */}
          <Menu.Root>
            <Menu.Trigger>
              <Tooltip content="Import File">
                <IconButton size="xs" variant={"plain"}>
                  <IconFileImport />
                </IconButton>
              </Tooltip>
            </Menu.Trigger>
            <Menu.Positioner>
              <Menu.Content>
                <Menu.Item
                  value={`${getTabInfo().id}.openFile`}
                  onClick={async () => {
                    try {
                      const path = await fileHandler.openFileDialog("json5");
                      await getConfigFromFile(path);
                    } catch {
                      toaster.create({
                        title: "Invalid File Path",
                        description: "The file path is invalid.",
                        type: "error",
                      });
                      return;
                    }
                  }}
                >
                  {"Open File..."}
                </Menu.Item>
                <Show when={recentConfigFilePaths().length >= 1}>
                  <Menu.Root positioning={{ placement: "right-end" }}>
                    <Menu.TriggerItem>
                      <Text width={`calc(100% - 0.5rem)`}>
                        {"Open Recent Files..."}
                      </Text>
                      <IconChevronRight />
                    </Menu.TriggerItem>
                    <Show when={recentConfigFilePaths().length >= 1}>
                      <Portal>
                        <Menu.Positioner>
                          <Menu.Content>
                            <For each={recentConfigFilePaths()}>
                              {(filePath) => {
                                if (filePath.length < 1) return;
                                const parseFilePath = filePath
                                  .replaceAll("\\", "/")
                                  .split("/");
                                const fileName = parseFilePath.pop();
                                const restFilePath = parseFilePath
                                  .slice(0 - 1)
                                  .join("/");
                                return (
                                  <Menu.Item
                                    value={filePath}
                                    onClick={async () =>
                                      await getConfigFromFile(filePath)
                                    }
                                  >
                                    <div>
                                      <Text>{fileName}</Text>
                                      <Text textStyle="xs" fontWeight="light">
                                        {restFilePath}
                                      </Text>
                                    </div>
                                  </Menu.Item>
                                );
                              }}
                            </For>
                          </Menu.Content>
                        </Menu.Positioner>
                      </Portal>
                    </Show>
                  </Menu.Root>
                </Show>
              </Menu.Content>
            </Menu.Positioner>
          </Menu.Root>

          <Tooltip content="Save as file">
            <IconButton
              variant={"plain"}
              size="xs"
              onClick={async () => await saveAsFile()}
            >
              <IconDeviceFloppy />
            </IconButton>
          </Tooltip>
          {/*Port Connect Button */}
          <div style={{ "border-left-width": "1px" }}>
            <PortConnectButton
              isConnect={
                typeof getTabContext().portId === "string" &&
                getTabContext().portId!.length > 0
              }
              onPortConnected={(port) => setTabContext("portId", port)}
            />
          </div>
          {/*Get from port */}
          <GetFromPortButton
            onGetFromPort={async () => {
              if (
                typeof getTabContext().portId === "undefined" ||
                (typeof getTabContext().portId === "string" &&
                  getTabContext().portId!.length === 0)
              ) {
                toaster.create({
                  title: "Port Connection Error",
                  description: "Port is not connected",
                  type: "error",
                });
                return;
              }
              await getFromPort(getTabContext().portId!);
            }}
          />
          {/* Save to port */}
          <SaveToPort
            onSaveToPort={async () => {
              if (
                typeof getTabContext().portId === "undefined" ||
                (typeof getTabContext().portId === "string" &&
                  getTabContext().portId!.length === 0)
              ) {
                toaster.create({
                  title: "Port Connection Error",
                  description: "Port is not connected",
                  type: "error",
                });
                return;
              }
              await saveToPort(getTabContext().portId!);
            }}
          />
          <div style={{ "border-left-width": "1px" }}>
            <Tooltip
              content={
                getTabContext().showDriverStatus
                  ? "Hide Driver status table"
                  : "Show Driver status table"
              }
            >
              <IconButton
                onClick={() =>
                  setTabContext(
                    "showDriverStatus",
                    !getTabContext().showDriverStatus,
                  )
                }
                size={"xs"}
                variant={"plain"}
                color={
                  getTabContext().showDriverStatus ? "accent.9" : "fg.subtle"
                }
              >
                <IconTableFilled />
              </IconButton>
            </Tooltip>
          </div>
        </Stack>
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
              >
                {getTabContext().filePath
                  ? `Get config from "${getTabContext().filePath}`
                  : getTabContext().portId && getTabContext().portId!.length > 0
                    ? `Get config from "${getTabContext().portId}".`
                    : `Get new config.`}
              </Text>
              <Text
                display="flex"
                justifySelf={"center"}
                marginTop="0.5em"
                textStyle="md"
              >
                {getTabContext().filePath
                  ? `Opening...`
                  : getTabContext().portId && getTabContext().portId!.length > 0
                    ? `Downloading...`
                    : `Opening...`}
              </Text>
            </div>
          }
        >
          <div
            ref={scrollContainer}
            style={{
              width: `100%`,
              height: `calc(100% - 2rem)`,
              "border-top-width": "1px",
            }}
          >
            <ConfigForm
              id={getTabInfo().id}
              description={configDescription()}
              originalFile={getTabContext().originalFile}
              changeUnits={getTabContext().changeUnit}
              focusedObjectKey={getTabContext().focusedTab}
              config={getTabContext().configForm!}
              linkedStatuses={getTabContext().configLinkedStatuses!}
              accordionStatuses={getTabContext().configAccordionStatuses!}
              gainLockStatuses={getTabContext().configGainLockStatuses!}
              formOverflowY={getTabContext().formOverflowY!}
            />
          </div>
        </Show>
      </div>
      <Show when={getTabContext().showDriverStatus}>
        <div style={{ width: "35rem", height: "100%" }}>
          <DriverStatus
            id={getTabInfo().id + "." + "driverStatus"}
            driverStatus={getTabContext().configForm!.state}
            accordionStatuses={getTabContext().configAccordionStatuses}
            portId={getTabContext().portId}
          />
        </div>
      </Show>
    </div>
  );
}
