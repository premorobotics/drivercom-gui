import { Panel } from "~/components/workspace/Panel/Panel";
import { PanelLayout } from "~/components/workspace//Panel/PanelLayout";
import { TabList } from "~/components/workspace/Tab/TabList";
import { Pages } from "~/stores/pages";
import { LogViewerTabPageContent } from "../features/logViewer/LogViewerTabPageContent";
import { toaster } from "~/components/ui/toast.tsx";
import { FileHandler } from "~/services/FileHandler";
import { generateNewLogViewerTab } from "~/services/TabFactory";
import { addNewTab, createLayout } from "~/stores/layout/layout-dao";
import { createSignal, onMount } from "solid-js";
import { Show } from "solid-js";

function LogViewer() {
  const [render, setRender] = createSignal<boolean>(false);

  onMount(() => {
    createLayout(Pages.LogViewer);
    setRender(true);
  });

  const fileHandler = new FileHandler();
  async function createLogViewerTab(key: string) {
    try {
      const filePath = await fileHandler.openFileDialog("csv");
      const newTab = generateNewLogViewerTab(filePath);
      addNewTab(key, newTab);
    } catch (e) {
      toaster.create({
        title: "Log viewer tab failed",
        description: e as string,
        type: "error",
      });
    }
  }

  return (
    <Show when={render()}>
      <div style={{ "overflow-y": "hidden", width: `100%`, height: "100%" }}>
        <PanelLayout id={Pages.LogViewer}>
          <Panel>
            <TabList
              onCreateTab={async (key) => {
                await createLogViewerTab(key);
              }}
            >
              <LogViewerTabPageContent />
            </TabList>
          </Panel>
        </PanelLayout>
      </div>
    </Show>
  );
}

export default LogViewer;
