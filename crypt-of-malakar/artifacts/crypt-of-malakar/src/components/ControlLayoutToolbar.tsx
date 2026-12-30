import "./ControlLayoutToolbar.css";
import type { ReactNode } from "react";

export type ControlLayoutToolbarProps = {
  selectedName: string;
  positionSummary: string;
  scalePercent: number;
  opacityPercent: number;
  snapEnabled: boolean;
  onSizeChange: (delta: -5 | 5) => void;
  onNudge: (dx: -1 | 0 | 1, dy: -1 | 0 | 1) => void;
  onOpacityChange: (delta: -10 | 10) => void;
  onToggleSnap: () => void;
  onResetOne: () => void;
  onResetAll: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onCancel: () => void;
  onDone: () => void;
};

type ToolbarButtonProps = {
  label: string;
  testId: string;
  onClick: () => void;
  variant?: "quiet" | "danger" | "confirm" | "toggle";
  active?: boolean;
  children?: ReactNode;
};

function ToolbarButton({
  label,
  testId,
  onClick,
  variant = "quiet",
  active = false,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      className={`clt-button clt-button--${variant}${active ? " is-active" : ""}`}
      aria-label={label}
      data-testid={testId}
      onClick={onClick}
    >
      {children ?? label}
    </button>
  );
}

export function ControlLayoutToolbar({
  selectedName,
  positionSummary,
  scalePercent,
  opacityPercent,
  snapEnabled,
  onSizeChange,
  onNudge,
  onOpacityChange,
  onToggleSnap,
  onResetOne,
  onResetAll,
  onCopy,
  onPaste,
  onCancel,
  onDone,
}: ControlLayoutToolbarProps) {
  return (
    <section className="control-layout-toolbar" aria-label="Control layout editor toolbar" data-testid="control-layout-toolbar">
      <div className="clt-heading">
        <div className="clt-selection">
          <span className="clt-kicker">EDITING CONTROL</span>
          <strong className="clt-selected-name">{selectedName}</strong>
          <span className="clt-position">{positionSummary}</span>
        </div>
        <div className="clt-adjustments">
          <div className="clt-control-group" aria-label={`Size ${scalePercent} percent`}>
            <span className="clt-group-label">SIZE <b>{scalePercent}%</b></span>
            <ToolbarButton label="Decrease size by 5 percent" testId="control-layout-size-decrease" onClick={() => onSizeChange(-5)}>−</ToolbarButton>
            <ToolbarButton label="Increase size by 5 percent" testId="control-layout-size-increase" onClick={() => onSizeChange(5)}>+</ToolbarButton>
          </div>
          <div className="clt-control-group" aria-label={`Opacity ${opacityPercent} percent`}>
            <span className="clt-group-label">OPACITY <b>{opacityPercent}%</b></span>
            <ToolbarButton label="Decrease opacity by 10 percent" testId="control-layout-opacity-decrease" onClick={() => onOpacityChange(-10)}>−</ToolbarButton>
            <ToolbarButton label="Increase opacity by 10 percent" testId="control-layout-opacity-increase" onClick={() => onOpacityChange(10)}>+</ToolbarButton>
          </div>
          <ToolbarButton
            label={`Snap ${snapEnabled ? "on" : "off"}`}
            testId="control-layout-snap-toggle"
            onClick={onToggleSnap}
            variant="toggle"
            active={snapEnabled}
          >
            <span>SNAP</span><b>{snapEnabled ? "ON" : "OFF"}</b>
          </ToolbarButton>
        </div>
      </div>

      <div className="clt-actions">
        <div className="clt-nudge-group" role="group" aria-label="Nudge selected control">
          <span className="clt-group-label">ANCHOR</span>
          <div className="clt-dpad">
            <ToolbarButton label="Nudge up" testId="control-layout-nudge-up" onClick={() => onNudge(0, -1)}>↑</ToolbarButton>
            <ToolbarButton label="Nudge left" testId="control-layout-nudge-left" onClick={() => onNudge(-1, 0)}>←</ToolbarButton>
            <ToolbarButton label="Nudge down" testId="control-layout-nudge-down" onClick={() => onNudge(0, 1)}>↓</ToolbarButton>
            <ToolbarButton label="Nudge right" testId="control-layout-nudge-right" onClick={() => onNudge(1, 0)}>→</ToolbarButton>
          </div>
        </div>
        <div className="clt-action-group" aria-label="Layout actions">
          <ToolbarButton label="Reset selected control" testId="control-layout-reset-one" onClick={onResetOne}>RESET ONE</ToolbarButton>
          <ToolbarButton label="Reset all controls" testId="control-layout-reset-all" onClick={onResetAll} variant="danger">RESET ALL</ToolbarButton>
          <ToolbarButton label="Copy layout" testId="control-layout-copy" onClick={onCopy}>COPY LAYOUT</ToolbarButton>
          <ToolbarButton label="Paste layout" testId="control-layout-paste" onClick={onPaste}>PASTE LAYOUT</ToolbarButton>
        </div>
        <div className="clt-decision-group">
          <ToolbarButton label="Cancel layout changes" testId="control-layout-cancel" onClick={onCancel} variant="danger">CANCEL</ToolbarButton>
          <ToolbarButton label="Finish editing layout" testId="control-layout-done" onClick={onDone} variant="confirm">DONE</ToolbarButton>
        </div>
      </div>
    </section>
  );
}

export default ControlLayoutToolbar;
