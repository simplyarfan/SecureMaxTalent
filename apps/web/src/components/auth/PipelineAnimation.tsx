"use client";

import { useEffect, useMemo, useState } from "react";
import { clsx } from "clsx";
import { Check } from "lucide-react";

// A small, looping pipeline: candidate cards glide one stage at a time, like the real board.
const STAGES = ["New", "Screening", "Interview", "Offer", "Hired"] as const;
const HIRED = STAGES.length - 1;

const COL_W = 104;
const GAP = 8;
const CARD_H = 50;
const HEAD_H = 30;
const ROWS = 4;
const STEP_MS = 1600;
/** How many steps a hired card stays before starting over as a new applicant */
const HIRED_LINGER_STEPS = 3;

interface Card {
  id: number;
  name: string;
  role: string;
  stage: number;
  /** Order within its column; lower sits higher */
  order: number;
  hiredFor: number;
}

const PEOPLE: { name: string; role: string }[] = [
  { name: "Sara A.", role: "Data engineer" },
  { name: "Faisal R.", role: "Security analyst" },
  { name: "Lina H.", role: "DBA" },
  { name: "Omar K.", role: "QA engineer" },
  { name: "Huda Z.", role: "Cloud engineer" },
  { name: "Majed S.", role: "Data analyst" },
  { name: "Reem T.", role: "DevOps" },
];

const START: number[] = [0, 0, 1, 1, 2, 3, 0];

function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function PipelineAnimation() {
  const [cards, setCards] = useState<Card[]>(() =>
    PEOPLE.map((p, i) => ({ ...p, id: i, stage: START[i], order: i, hiredFor: 0 }))
  );
  const [lastMove, setLastMove] = useState<{ name: string; stage: number } | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setTick((t) => t + 1), STEP_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (tick === 0) return;
    setCards((prev) => {
      const next = prev.map((c) => ({ ...c }));
      // Hired cards rest for a moment, then come back as fresh applicants
      for (const c of next) {
        if (c.stage === HIRED) {
          c.hiredFor += 1;
          if (c.hiredFor > HIRED_LINGER_STEPS) {
            c.stage = 0;
            c.hiredFor = 0;
            c.order = tick * 10;
          }
        }
      }
      // Move one card forward, choosing a column that isn't full
      const movable = next.filter((c) => {
        if (c.stage >= HIRED) return false;
        const target = next.filter((o) => o.stage === c.stage + 1).length;
        return target < ROWS;
      });
      if (movable.length > 0) {
        const pick = movable[(tick * 7) % movable.length];
        pick.stage += 1;
        pick.order = tick * 10 + 5;
        setLastMove({ name: pick.name, stage: pick.stage });
      }
      return next;
    });
  }, [tick]);

  // Slot each card within its column by order
  const positions = useMemo(() => {
    const map = new Map<number, { x: number; y: number }>();
    STAGES.forEach((_, col) => {
      cards
        .filter((c) => c.stage === col)
        .sort((a, b) => a.order - b.order)
        .slice(0, ROWS)
        .forEach((c, row) => map.set(c.id, { x: col * (COL_W + GAP), y: HEAD_H + row * (CARD_H + GAP) }));
    });
    return map;
  }, [cards]);

  const width = STAGES.length * COL_W + (STAGES.length - 1) * GAP;
  const height = HEAD_H + ROWS * (CARD_H + GAP);

  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <div className="relative" style={{ width, height }}>
        {/* Columns */}
        {STAGES.map((label, col) => (
          <div
            key={label}
            className="absolute top-0 rounded-xl bg-white/[0.03] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]"
            style={{ left: col * (COL_W + GAP), width: COL_W, height }}
          >
            <p className="flex h-[30px] items-center gap-1.5 px-2.5 text-[11.5px] font-medium text-[#9a9aa3]">
              <span className={clsx("h-1.5 w-1.5 rounded-full", col === HIRED ? "bg-emerald-400" : col === 2 ? "bg-primary" : "bg-white/30")} />
              {label}
            </p>
          </div>
        ))}

        {/* Cards */}
        {cards.map((c) => {
          const pos = positions.get(c.id);
          if (!pos) return null;
          const hired = c.stage === HIRED;
          const fresh = lastMove?.name === c.name;
          return (
            <div
              key={c.id}
              className={clsx(
                "absolute left-0 top-0 flex items-center gap-2 rounded-[10px] px-2 transition-[transform,background-color,box-shadow] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]",
                hired
                  ? "bg-emerald-500/15 shadow-[inset_0_0_0_1px_rgba(52,211,153,0.25)]"
                  : fresh
                    ? "bg-white/[0.14] shadow-[0_8px_24px_-8px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]"
                    : "bg-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
              )}
              style={{
                width: COL_W - 8,
                height: CARD_H,
                transform: `translate(${pos.x + 4}px, ${pos.y}px)`,
              }}
            >
              <span
                className={clsx(
                  "grid h-6 w-6 shrink-0 place-items-center rounded-full text-[9.5px] font-semibold",
                  hired ? "bg-emerald-400 text-[#0b0b0f]" : "bg-white/15 text-white"
                )}
              >
                {hired ? <Check className="h-3 w-3" strokeWidth={3} /> : initials(c.name)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[11.5px] font-medium leading-tight text-white">{c.name}</span>
                <span className="block truncate text-[10px] leading-tight text-[#9a9aa3]">{c.role}</span>
              </span>
            </div>
          );
        })}
      </div>

      {/* Live caption */}
      <p className="h-5 text-[13px] text-[#9a9aa3]">
        {lastMove ? (
          <span key={`${lastMove.name}-${lastMove.stage}-${tick}`} className="inline-flex animate-[fadeUp_400ms_ease-out] items-center gap-2">
            <span className={clsx("h-1.5 w-1.5 rounded-full", lastMove.stage === HIRED ? "bg-emerald-400" : "bg-primary")} />
            <span className="text-white">{lastMove.name}</span>
            {lastMove.stage === HIRED ? "was hired" : `moved to ${STAGES[lastMove.stage]}`}
          </span>
        ) : (
          "Your pipeline, live."
        )}
      </p>
    </div>
  );
}
