export type PanelOrientation = "horizontal" | "vertical";

export type PanelSizeContext = {
  id: string;
  size: number;
  childPanel?: {
    orientation: PanelOrientation;
    panelContexts: PanelSizeContext[];
  };
};

export type TabLocation =
  | "none"
  | "rightSplitter"
  | "leftSplitter"
  | "topSplitter"
  | "bottomSplitter"
  | "otherPanel"
  | "tabList"
  | "centerSplitter";
