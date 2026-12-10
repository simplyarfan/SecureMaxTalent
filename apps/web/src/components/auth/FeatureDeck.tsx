"use client";

import { useEffect, useState } from "react";
import { clsx } from "clsx";
import {
  BarChart3,
  CalendarClock,
  Check,
  KanbanSquare,
  ListChecks,
  Sparkles,
  Users,
  Video,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

// A deck of cards on the sign-in panel. Every few seconds the front card swipes
// away and the next feature comes forward, each with a small preview of the app.
const SWIPE_MS = 3400;
const CARD_H = 224;
// How far each card behind the front one sits, in px and scale
const STACK_OFFSET = 12;
const STACK_SCALE = 0.05;
const VISIBLE_BEHIND = 2;

interface Feature {
  key: string;
  icon: LucideIcon;
  title: string;
  text: string;
  preview: React.ReactNode;
}

/* ---------- Small previews, drawn with plain elements ---------- */

function PipelinePreview() {
  const cols = [
    { name: "New", n: 4 },
    { name: "Screening", n: 3 },
    { name: "Interview", n: 2 },
    { name: "Offer", n: 1 },
  ];
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {cols.map((c) => (
        <div key={c.name} className="rounded-lg bg-white/[0.05] p-1.5">
          <p className="mb-1.5 flex items-center justify-between text-[10.5px] text-white/60">
            {c.name} <span className="tabular-nums text-white/40">{c.n}</span>
          </p>
          {Array.from({ length: Math.min(c.n, 2) }).map((_, i) => (
            <div key={i} className="mb-1 h-5 rounded-md bg-white/[0.09]" />
          ))}
        </div>
      ))}
    </div>
  );
}

function MatchPreview() {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-white/[0.05] p-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 text-[11px] font-semibold">FR</span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium">Faisal Rahman</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {["SIEM", "Incident response", "Python"].map((s) => (
            <span key={s} className="rounded-md bg-white/[0.08] px-1.5 py-0.5 text-[10.5px] text-white/75">
              {s}
            </span>
          ))}
        </div>
      </div>
      <div className="text-right">
        <p className="text-[20px] font-semibold tabular-nums leading-none text-emerald-300">92%</p>
        <p className="mt-1 text-[10.5px] text-white/50">match</p>
      </div>
    </div>
  );
}

function InterviewPreview() {
  return (
    <div className="flex flex-col gap-1.5">
      {[
        { day: "SUN", time: "10:00", who: "Majed Al-Shehri", what: "Video call" },
        { day: "MON", time: "13:30", who: "Huda Zahrani", what: "Technical round" },
      ].map((r) => (
        <div key={r.who} className="flex items-center gap-3 rounded-xl bg-white/[0.05] px-3 py-2">
          <span className="w-12 text-center">
            <span className="block text-[9.5px] text-white/50">{r.day}</span>
            <span className="block text-[12.5px] font-semibold tabular-nums">{r.time}</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] font-medium">{r.who}</span>
            <span className="block text-[11px] text-white/55">{r.what}</span>
          </span>
          <Video className="h-3.5 w-3.5 text-white/50" aria-hidden="true" />
        </div>
      ))}
    </div>
  );
}

function PoolPreview() {
  return (
    <div className="flex items-center justify-between rounded-xl bg-white/[0.05] p-3">
      <div>
        <p className="text-[13px] font-medium">Cloud engineers</p>
        <p className="text-[11px] text-white/55">18 people · 3 added this month</p>
      </div>
      <div className="flex -space-x-2">
        {["SA", "HZ", "OK", "RT"].map((i) => (
          <span key={i} className="grid h-7 w-7 place-items-center rounded-full border-2 border-[#1c1c21] bg-white/15 text-[10px] font-semibold">
            {i}
          </span>
        ))}
      </div>
    </div>
  );
}

function TasksPreview() {
  return (
    <div className="flex flex-col gap-1.5">
      {[
        { t: "Send offer to Majed", done: true },
        { t: "Review 4 new applicants", done: false },
        { t: "Book panel for Huda", done: false },
      ].map((r) => (
        <div key={r.t} className="flex items-center gap-2.5 rounded-lg bg-white/[0.05] px-3 py-2">
          <span
            className={clsx(
              "grid h-4 w-4 place-items-center rounded-full border",
              r.done ? "border-emerald-400 bg-emerald-400 text-ink" : "border-white/35"
            )}
          >
            {r.done && <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />}
          </span>
          <span className={clsx("text-[12.5px]", r.done && "text-white/45 line-through")}>{r.t}</span>
        </div>
      ))}
    </div>
  );
}

function ReportsPreview() {
  const bars = [38, 54, 46, 70, 62, 84];
  return (
    <div className="flex items-end gap-2 rounded-xl bg-white/[0.05] px-3 pb-2 pt-3">
      {bars.map((h, i) => (
        <span key={i} className="flex-1 rounded-t-md bg-white/20" style={{ height: `${h}px` }}>
          {i === bars.length - 1 && <span className="block h-full rounded-t-md bg-primary" />}
        </span>
      ))}
    </div>
  );
}

const FEATURES: Feature[] = [
  { key: "pipeline", icon: KanbanSquare, title: "One board for every role", text: "Move people from new to hired, one step at a time.", preview: <PipelinePreview /> },
  { key: "match", icon: Sparkles, title: "CVs matched for you", text: "Each applicant is scored against the skills the role needs.", preview: <MatchPreview /> },
  { key: "interviews", icon: CalendarClock, title: "Interviews in your calendar", text: "Book Teams calls and send invites without leaving the app.", preview: <InterviewPreview /> },
  { key: "pools", icon: Users, title: "Talent pools", text: "Keep strong people close for the next opening.", preview: <PoolPreview /> },
  { key: "tasks", icon: ListChecks, title: "Tasks and reminders", text: "Hand work to colleagues and see what's due today.", preview: <TasksPreview /> },
  { key: "reports", icon: BarChart3, title: "Hiring at a glance", text: "See time to hire and where applicants drop off.", preview: <ReportsPreview /> },
];

/** Where a card sits relative to the front of the deck. */
function cardStyle(pos: number, total: number): React.CSSProperties {
  // The card that just left: swiped off to the left
  if (pos === total - 1) {
    return { transform: "translateX(-115%) rotate(-7deg)", opacity: 0, zIndex: total + 1 };
  }
  const depth = Math.min(pos, VISIBLE_BEHIND + 1);
  return {
    transform: `translateY(${depth * STACK_OFFSET}px) scale(${1 - depth * STACK_SCALE})`,
    opacity: pos > VISIBLE_BEHIND ? 0 : 1 - pos * 0.25,
    // Cards further back read lighter, like a real stack
    filter: pos === 0 ? "none" : `brightness(${1 + pos * 0.25})`,
    zIndex: total - pos,
  };
}

export function FeatureDeck() {
  const [front, setFront] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduceMotion(mq.matches);
    const onChange = () => setReduceMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (paused || reduceMotion) return;
    const id = window.setInterval(() => setFront((f) => (f + 1) % FEATURES.length), SWIPE_MS);
    return () => window.clearInterval(id);
  }, [paused, reduceMotion]);

  const total = FEATURES.length;

  return (
    <div
      className="flex w-full max-w-[520px] flex-col gap-5"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="relative" style={{ height: CARD_H + VISIBLE_BEHIND * STACK_OFFSET }} aria-live="polite">
        {FEATURES.map((f, i) => {
          const pos = (i - front + total) % total;
          const Icon = f.icon;
          return (
            <article
              key={f.key}
              aria-hidden={pos !== 0}
              className={clsx(
                "absolute inset-x-0 top-0 flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#1c1c21] p-5 text-white shadow-[0_20px_50px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)]",
                !reduceMotion && "transition-[transform,opacity,filter] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
              )}
              style={{ height: CARD_H, transformOrigin: "50% 100%", ...cardStyle(pos, total) }}
            >
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-[15px] font-semibold">{f.title}</h3>
                  <p className="text-[13px] text-white/60">{f.text}</p>
                </div>
              </div>
              <div className="mt-auto">{f.preview}</div>
            </article>
          );
        })}
      </div>

      {/* Which card is showing; also lets people jump to one */}
      <div className="flex items-center gap-1.5" role="tablist" aria-label="Features">
        {FEATURES.map((f, i) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={i === front}
            aria-label={f.title}
            onClick={() => setFront(i)}
            className={clsx(
              "h-1.5 rounded-full transition-all duration-500",
              i === front ? "w-6 bg-white" : "w-1.5 bg-white/25 hover:bg-white/45"
            )}
          />
        ))}
      </div>
    </div>
  );
}
