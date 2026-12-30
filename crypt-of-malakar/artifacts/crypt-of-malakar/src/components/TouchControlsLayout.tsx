import React, {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

type TouchControlsLayoutProps = {
  leftHanded: boolean;
  portraitDefaultPositions?: boolean;
  movementEnabled?: boolean;
  actionsEnabled?: boolean;
  className: string;
  style?: CSSProperties;
  containerRef?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
};

export function TouchControlsLayout({
  leftHanded,
  portraitDefaultPositions = false,
  movementEnabled = true,
  actionsEnabled = true,
  className,
  style,
  containerRef,
  children,
}: TouchControlsLayoutProps) {
  const layoutRef = useRef<HTMLDivElement | null>(null);
  const focusedControlRef = useRef<{
    element: HTMLElement;
    ariaLabel: string | null;
  } | null>(null);

  useIsomorphicLayoutEffect(() => {
    const savedFocus = focusedControlRef.current;
    focusedControlRef.current = null;
    const focusedControl =
      savedFocus &&
      (layoutRef.current?.contains(savedFocus.element)
        ? savedFocus.element
        : savedFocus.ariaLabel
          ? Array.from(
              layoutRef.current?.querySelectorAll<HTMLElement>(
                "[aria-label]",
              ) ?? [],
            ).find(
              (element) =>
                element.getAttribute("aria-label") === savedFocus.ariaLabel,
            )
          : null);
    if (focusedControl && document.activeElement !== focusedControl) {
      focusedControl.focus({ preventScroll: true });
    }
  }, [leftHanded]);

  return (
    <div
      data-left-handed={leftHanded}
      data-portrait-default-positions={portraitDefaultPositions ? "true" : "false"}
      data-movement-enabled={movementEnabled}
      data-actions-enabled={actionsEnabled}
      className={className}
      style={style}
      onFocusCapture={(event) => {
        if (event.target instanceof HTMLElement) {
          focusedControlRef.current = {
            element: event.target,
            ariaLabel: event.target.getAttribute("aria-label"),
          };
        }
      }}
      onBlurCapture={(event) => {
        const nextTarget = event.relatedTarget;
        if (
          nextTarget instanceof Node &&
          !event.currentTarget.contains(nextTarget)
        ) {
          focusedControlRef.current = null;
        }
      }}
      ref={(node) => {
        layoutRef.current = node;
        if (containerRef) containerRef.current = node;
      }}
    >
      {leftHanded ? React.Children.toArray(children).reverse() : children}
    </div>
  );
}
