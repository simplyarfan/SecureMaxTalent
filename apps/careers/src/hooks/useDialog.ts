"use client";

import { useEffect, useRef } from "react";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

const FIELD = "input:not([disabled]):not([type='hidden']):not([type='checkbox']):not([type='radio']),textarea:not([disabled]),select:not([disabled])";

// Open dialogs, newest last, so only the top one reacts to Escape and Tab
const openDialogs: HTMLElement[] = [];

function visibleFocusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

interface UseDialogOptions {
  /** For dialogs that stay mounted while closed */
  open?: boolean;
  /** Ignore Escape while this is true, for example while saving */
  preventClose?: boolean;
  /** Focus the first text field instead of the first control (default true) */
  focusField?: boolean;
}

/**
 * Keyboard behaviour for a modal dialog: moves focus in when it opens, keeps Tab
 * inside it, closes on Escape, and gives focus back to where it was on close.
 * Attach the returned ref to the dialog's outer element.
 */
export function useDialog<T extends HTMLElement = HTMLDivElement>(onClose: () => void, options: UseDialogOptions = {}) {
  const ref = useRef<T>(null);
  const onCloseRef = useRef(onClose);
  const preventCloseRef = useRef(options.preventClose ?? false);
  onCloseRef.current = onClose;
  preventCloseRef.current = options.preventClose ?? false;
  const focusField = options.focusField ?? true;
  const open = options.open ?? true;

  useEffect(() => {
    const root = ref.current;
    if (!open || !root) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    openDialogs.push(root);

    if (!root.contains(document.activeElement)) {
      const target =
        root.querySelector<HTMLElement>("[autofocus]") ??
        (focusField ? root.querySelector<HTMLElement>(FIELD) : null) ??
        visibleFocusables(root)[0];
      if (target) target.focus({ preventScroll: true });
      else {
        root.tabIndex = -1;
        root.focus({ preventScroll: true });
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== root) return;
      if (e.key === "Escape") {
        if (preventCloseRef.current) return;
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const items = visibleFocusables(root);
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !root.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !root.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      const i = openDialogs.lastIndexOf(root);
      if (i >= 0) openDialogs.splice(i, 1);
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true });
    };
  }, [open, focusField]);

  return ref;
}
