"use client";

import { useId, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { Check, ChevronsUpDown } from "lucide-react";

interface ComboboxProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
  invalid?: boolean;
  className?: string;
}

/** A text box with our own suggestion list: pick one, or type something new. */
export function Combobox({ id, value, onChange, options, placeholder, invalid, className }: ComboboxProps) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [typed, setTyped] = useState(false);

  // While typing, narrow the list; when just opened, show everything
  const matches = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!typed || !q) return options;
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, value, typed]);

  const pick = (option: string) => {
    onChange(option);
    setOpen(false);
    setTyped(false);
    setActive(-1);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, matches.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && open && active >= 0 && matches[active]) {
      e.preventDefault();
      pick(matches[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={invalid}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value);
          setTyped(true);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className={clsx(className, "pr-9")}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Show options"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setOpen((o) => !o);
          setTyped(false);
          inputRef.current?.focus();
        }}
        className="absolute inset-y-0 right-0 grid w-9 place-items-center text-ink-soft"
      >
        <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && matches.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-[60] mt-1.5 max-h-64 animate-[select-in_120ms_ease-out] overflow-y-auto overscroll-contain rounded-xl border border-black/[0.08] bg-white/95 p-1 text-[14px] text-ink shadow-[0_12px_36px_-6px_rgba(11,11,15,0.22),0_2px_6px_rgba(11,11,15,0.06)] backdrop-blur-xl motion-reduce:animate-none"
        >
          {matches.map((option, index) => {
            const selected = option === value;
            return (
              <li
                key={option}
                role="option"
                aria-selected={selected}
                onMouseMove={() => setActive(index)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(option)}
                className={clsx(
                  "flex cursor-default select-none items-center gap-2 rounded-lg py-1.5 pl-2 pr-3",
                  index === active && "bg-ink/[0.06]",
                  selected && "font-medium"
                )}
              >
                <Check className={clsx("h-4 w-4 shrink-0", selected ? "text-ink" : "invisible")} aria-hidden="true" />
                {option}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
