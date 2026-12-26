// One pop-up for the whole Hub, so every pop-up behaves the same way on a phone:
// it closes with Escape (and the backdrop, if the screen says so), the page behind it stops
// scrolling, focus stays inside and goes back where it was, and it fits above the keyboard.
import type { ReactNode } from "react";
import { NativeSheet } from "@/components/NativeSheet";

export function HubModal({
  title, onClose, children, footer, size = "md", closeOnBackdrop = false, hideClose = false, label,
}: {
  title: string;
  /** Called by Escape, the close button and (if allowed) a tap on the backdrop. Leave out for a pop-up that has to be answered. */
  onClose?: () => void;
  children: ReactNode;
  /** Buttons kept at the bottom of the pop-up while the rest scrolls. */
  footer?: ReactNode;
  /** "full" covers the whole screen, like a notes app. */
  size?: "sm" | "md" | "lg" | "full";
  closeOnBackdrop?: boolean;
  hideClose?: boolean;
  label?: string;
}) {
  // The iPhone's own sheet (components/NativeSheet.tsx): full height under the clock, Cancel and the title at the
  // top, grey grouped page, focus after it slides in so the keyboard never makes it jump (Dec 25, 2026).
  return (
    <NativeSheet title={title} label={label} onClose={hideClose ? undefined : onClose} closeOnShade={closeOnBackdrop} doneLabel="" legacy
      footer={footer} wide={size === "lg" || size === "full"} testId="hub-modal" zClass="z-[70]">
      {children}
    </NativeSheet>
  );
}
