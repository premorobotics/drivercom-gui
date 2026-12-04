import { recentConfigFilePaths } from "~/stores/recent-file-paths";
import { Panel } from "~/components/workspace/Panel/Panel.tsx";
import { PanelLayout } from "~/components/workspace/Panel/PanelLayout.tsx";
import { TabList } from "~/components/workspace/Tab/TabList";
import { ConfigTabContent } from "../features/configuration/ConfigTabContent";
import { createEffect, createSignal, on, onMount, Show } from "solid-js";
import { load } from "@tauri-apps/plugin-store";
import { generateNewConfigTab } from "~/services/TabFactory.ts";
import { Pages } from "~/stores/pages";
import { createLayout } from "~/stores/layout/layout-dao";
import { addNewTab } from "~/stores/layout/layout-dao";

function Configuration() {
  const [render, setRender] = createSignal<boolean>(false);

  onMount(() => {
    // Add a configuration tab first if no tabs exist.
    const newTabStoreKey = createLayout(Pages.Configuration);
    if (typeof newTabStoreKey === "string") {
      createNewConfigTab(newTabStoreKey);
    }
    setRender(true);
  });

  const createNewConfigTab = (key: string) => {
    setRender(false);
    const newConfigTab = generateNewConfigTab();
    addNewTab(key, newConfigTab);
    setRender(true);
  };

  // This effect runs  whenever recent config file path list is updated,
  // and save it directly to disk via the Tauri Store API().
  // We can't rely onCleanup for this, since cleanup callbacks aren't
  // guaranteed to run if the window is closed abruptly.
  // That's why we save on every update inside the effect body itself,
  // instead of deferring it to cleanup.
  createEffect(
    on(
      () => recentConfigFilePaths(),
      async () => {
        const store = await load("store.json", {
          defaults: {
            configFilePath: undefined,
            logFilePath: undefined,
            ipHistory: undefined,
          },
          autoSave: false,
        });
        store.set("configFilePath", recentConfigFilePaths());
      },
      { defer: true },
    ),
  );

  return (
    <>
      <Show when={render()}>
        <PanelLayout id={Pages.Configuration}>
          <Panel>
            <TabList
              onCreateTab={(tabStoreKey) => {
                createNewConfigTab(tabStoreKey);
              }}
            >
              <ConfigTabContent />
            </TabList>
          </Panel>
        </PanelLayout>
      </Show>
    </>
  );
}

export default Configuration;
