// Same listbox as apps/web/src/components/ui/Select.tsx, so dropdowns look and work the same in both apps.
"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { clsx } from "clsx";
import { Check, ChevronsUpDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  /** Used when no visible <label htmlFor> points at the select */
  "aria-label"?: string;
  id?: string;
  disabled?: boolean;
  /** field: a form input. pill: a small grey tile, for inline choices in tables and toolbars */
  variant?: "field" | "pill";
  /** Extra classes for the button, e.g. a width */
  className?: string;
}

const MENU_GAP_PX = 6;
const MENU_MAX_HEIGHT_PX = 288;
const VIEWPORT_MARGIN_PX = 12;
const TYPEAHEAD_RESET_MS = 600;

interface MenuPosition {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
  openUp: boolean;
}

/**
 * Our own dropdown, in place of the browser's <select>.
 * Looks like a macOS / iOS menu: a frosted panel with a tick beside the current choice.
 * Keyboard: arrows move, Enter or Space picks, Escape closes, Home and End jump, typing a letter finds an option.
 */
export function Select({
  value,
  onChange,
  options,
  "aria-label": ariaLabel,
  id,
  disabled,
  variant = "field",
  className,
}: SelectProps) {
  const autoId = useId();
  const buttonId = id ?? `select-${autoId}`;
  const listId = `${buttonId}-list`;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typeahead = useRef({ text: "", timer: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState<MenuPosition | null>(null);

  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const selected = options.find((o) => o.value === value);

  // Place the menu under the button, or above it when there isn't room below
  const place = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const below = window.innerHeight - rect.bottom - VIEWPORT_MARGIN_PX;
    const above = rect.top - VIEWPORT_MARGIN_PX;
    const openUp = below < Math.min(MENU_MAX_HEIGHT_PX, 160) && above > below;
    setPosition({
      left: rect.left,
      top: openUp ? rect.top - MENU_GAP_PX : rect.bottom + MENU_GAP_PX,
      width: rect.width,
      maxHeight: Math.min(MENU_MAX_HEIGHT_PX, (openUp ? above : below) - MENU_GAP_PX),
      openUp,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  // Close on a click anywhere else
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!buttonRef.current?.contains(target) && !listRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // Keep the highlighted option in view
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, position]);

  const openMenu = () => {
    if (disabled || options.length === 0) return;
    setActive(selectedIndex);
    setOpen(true);
  };

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  };

  const pick = (index: number) => {
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
    close();
  };

  const findByTyping = (key: string) => {
    window.clearTimeout(typeahead.current.timer);
    typeahead.current.text += key.toLowerCase();
    typeahead.current.timer = window.setTimeout(() => (typeahead.current.text = ""), TYPEAHEAD_RESET_MS);
    const match = options.findIndex((o) => o.label.toLowerCase().startsWith(typeahead.current.text));
    if (match >= 0) setActive(match);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((i) => Math.min(options.length - 1, i + 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((i) => Math.max(0, i - 1));
        break;
      case "Home":
        e.preventDefault();
        setActive(0);
        break;
      case "End":
        e.preventDefault();
        setActive(options.length - 1);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        pick(active);
        break;
      case "Escape":
        e.preventDefault();
        e.stopPropagation(); // don't also close a dialog behind the menu
        close();
        break;
      case "Tab":
        close(false);
        break;
      default:
        if (e.key.length === 1) findByTyping(e.key);
    }
  };

  return (
    <>
      <button
        ref={buttonRef}
        id={buttonId}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onKeyDown}
        className={clsx(
          "inline-flex items-center justify-between gap-2 whitespace-nowrap text-left text-ink transition-[background-color,box-shadow] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 disabled:cursor-default disabled:opacity-60",
          variant === "field"
            ? "h-10 rounded-xl border border-line bg-white px-3.5 text-[14px] hover:border-ink/20"
            : "h-8 rounded-lg bg-black/[0.05] pl-3 pr-2 text-[13px] font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] hover:bg-black/[0.08] disabled:hover:bg-black/[0.05]",
          open && variant === "field" && "border-ink/25 ring-2 ring-ink/10",
          className
        )}
      >
        <span className="min-w-0 truncate">{selected?.label ?? ""}</span>
        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-ink-soft" aria-hidden="true" />
      </button>

      {open &&
        position &&
        createPortal(
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-labelledby={buttonId}
            tabIndex={-1}
            onKeyDown={onKeyDown}
            style={{
              left: position.left,
              top: position.top,
              minWidth: position.width,
              maxHeight: position.maxHeight,
            }}
            className={clsx(
              "fixed z-[200] overflow-y-auto overscroll-contain rounded-xl border border-black/[0.08] bg-white/90 p-1 text-[14px] text-ink shadow-[0_12px_36px_-6px_rgba(11,11,15,0.22),0_2px_6px_rgba(11,11,15,0.06)] backdrop-blur-xl backdrop-saturate-150",
              "animate-[select-in_120ms_ease-out] motion-reduce:animate-none",
              position.openUp ? "origin-bottom -translate-y-full" : "origin-top"
            )}
          >
            {options.map((option, index) => {
              const isSelected = option.value === value;
              return (
                <li
                  key={option.value}
                  id={`${listId}-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={isSelected}
                  onMouseMove={() => setActive(index)}
                  onMouseDown={(e) => e.preventDefault()} // keep focus on the button
                  onClick={() => pick(index)}
                  className={clsx(
                    "flex cursor-default select-none items-center gap-2 whitespace-nowrap rounded-lg py-1.5 pl-2 pr-3",
                    index === active ? "bg-ink/[0.06]" : "",
                    isSelected && "font-medium"
                  )}
                >
                  <Check className={clsx("h-4 w-4 shrink-0", isSelected ? "text-ink" : "invisible")} aria-hidden="true" />
                  {option.label}
                </li>
              );
            })}
          </ul>,
          document.body
        )}
    </>
  );
}
