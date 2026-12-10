"use client";

import { useEffect } from "react";

/**
 * Gives dialogs and toasts an exit animation without touching each component.
 *
 * React removes a closed dialog from the page at once, so there is nothing left
 * to animate. This watches for that removal, puts a frozen copy back for a
 * moment, plays the "leaving" animation from globals.css on it, then removes it.
 * The copy is inert and hidden from screen readers, so focus and assistive tech
 * already treat the dialog as closed.
 */

/** Longest exit animation in globals.css, plus a little slack */
const EXIT_FALLBACK_MS = 400;

function findOverlay(node: Element): Element | null {
  if (node.classList.contains("fixed")) return node;
  const parent = node.parentElement;
  return parent && parent.classList.contains("fixed") ? parent : null;
}

/** Dialog overlays inside a removed node. Must be read before the node leaves the DOM tree we look at. */
function overlaysIn(root: Element): Element[] {
  const found = new Set<Element>();
  const modals = root.matches('[aria-modal="true"]')
    ? [root, ...Array.from(root.querySelectorAll('[aria-modal="true"]'))]
    : Array.from(root.querySelectorAll('[aria-modal="true"]'));
  for (const modal of modals) {
    const overlay = findOverlay(modal);
    // Only overlays that sit inside the removed subtree (or are its root)
    if (overlay && (overlay === root || root.contains(overlay))) found.add(overlay);
  }
  // Keep the outermost overlay only
  return Array.from(found).filter((el) => !Array.from(found).some((o) => o !== el && o.contains(el)));
}

/** A frozen, non-interactive copy of an element, with typed text kept */
function freezeCopy(el: Element): HTMLElement {
  const copy = el.cloneNode(true) as HTMLElement;
  const live = el.querySelectorAll("input, textarea, select");
  const copied = copy.querySelectorAll("input, textarea, select");
  live.forEach((field, i) => {
    const target = copied[i] as HTMLInputElement | undefined;
    if (target) target.value = (field as HTMLInputElement).value;
  });
  copy.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
  copy.removeAttribute("id");
  copy.removeAttribute("role");
  copy.removeAttribute("aria-modal");
  copy.querySelectorAll("[role]").forEach((n) => {
    // Keep aria-modal so CSS can find the panel, but drop roles screen readers would announce
    n.removeAttribute("role");
  });
  copy.setAttribute("aria-hidden", "true");
  copy.setAttribute("inert", "");
  copy.classList.add("motion-leaving");
  return copy;
}

function playExit(copy: HTMLElement, parent: Node, before: Node | null) {
  parent.insertBefore(copy, before && before.parentNode === parent ? before : null);
  let done = false;
  const remove = () => {
    if (done) return;
    done = true;
    copy.remove();
  };
  // Wait for every animation on the copy and its children to finish
  requestAnimationFrame(() => {
    const animations = copy.getAnimations({ subtree: true });
    if (animations.length === 0) return remove();
    Promise.allSettled(animations.map((a) => a.finished)).then(remove);
  });
  window.setTimeout(remove, EXIT_FALLBACK_MS);
}

export function MotionLayer() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

    const observer = new MutationObserver((mutations) => {
      if (reduce.matches) return;
      for (const m of mutations) {
        m.removedNodes.forEach((node) => {
          if (!(node instanceof Element) || node.classList.contains("motion-leaving")) return;

          // Toasts go back where they were, so the stack keeps its order while one slides away
          if (node.getAttribute("data-motion-exit") === "toast" && m.target.isConnected) {
            playExit(freezeCopy(node), m.target, m.nextSibling);
            return;
          }

          // Dialogs cover the whole screen, so the copy can sit on <body>
          for (const overlay of overlaysIn(node)) {
            playExit(freezeCopy(overlay), document.body, null);
          }
        });
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  return null;
}
