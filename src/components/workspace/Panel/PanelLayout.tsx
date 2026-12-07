import { JSX } from "solid-js/jsx-runtime";
import {
  getPageKey,
  getPanelStore,
  hasPageKey,
  hasPanelStore,
} from "~/stores/layout/layout-dao.ts";
import { Pages } from "~/stores/pages.ts";
import { PanelGroup } from "./PanelGroup";

export type PanelLayoutProps = JSX.HTMLAttributes<HTMLDivElement> & {
  id: Pages;
};

export function PanelLayout(props: PanelLayoutProps) {
  if (!hasPageKey(props.id)) return;
  const panelStoreKey = getPageKey(props.id)!;
  if (!hasPanelStore(panelStoreKey)) return;
  const [getPanelContext, setPanelContext] = getPanelStore(panelStoreKey)!;

  return (
    <PanelGroup
      panelStoreKey={panelStoreKey}
      panels={getPanelContext}
      setPanels={setPanelContext}
      orientation="horizontal"
    >
      {props.children}
    </PanelGroup>
  );
}
