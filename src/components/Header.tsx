"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar, Rocket } from "lucide-react";
import { CalendarModal } from "./CalendarModal";
import { ThemeToggle } from "./ThemeToggle";

interface HeaderProps {
  compact?: boolean;
  onScrollSection?: (id: string) => void;
  showWorkspaceCta?: boolean;
  rightSlot?: React.ReactNode;
}

export function Header({
  compact = false,
  onScrollSection,
  showWorkspaceCta = true,
  rightSlot,
}: HeaderProps) {
  const [calendarOpen, setCalendarOpen] = useState(false);

  return (
    <>
      <header className={`br-header ${compact ? "br-header-compact" : ""}`}>
        <div className="mx-auto flex h-16 max-w-[1240px] min-w-0 items-center gap-1.5 px-2.5 sm:gap-4 sm:px-6">
          <Link
            href="/"
            className="min-w-0 shrink truncate font-display text-[1.25rem] tracking-[-0.02em] text-[var(--t-ink)] no-underline sm:shrink-0 sm:text-[1.65rem]"
            style={{ fontWeight: 500 }}
          >
            BriefReady
          </Link>

          <span className="br-readout hidden shrink-0 sm:inline-flex">
            <span className="br-dot" style={{ background: "var(--t-ok)" }} />
            Online
          </span>

          {onScrollSection && (
            <nav
              aria-label="Main"
              className="ml-auto hidden min-w-0 items-center gap-1 md:flex"
            >
              <button
                type="button"
                onClick={() => onScrollSection("how")}
                className="btn-quiet px-3 py-1.5 text-[14px]"
              >
                How it works
              </button>
              <button
                type="button"
                onClick={() => onScrollSection("truth")}
                className="btn-quiet px-3 py-1.5 text-[14px]"
              >
                Accuracy
              </button>
              <button
                type="button"
                onClick={() => onScrollSection("samples")}
                className="btn-quiet px-3 py-1.5 text-[14px]"
              >
                Examples
              </button>
              <button
                type="button"
                onClick={() => setCalendarOpen(true)}
                className="btn-secondary ml-1 rounded-full px-3.5 py-1.5 text-[13.5px]"
              >
                <Calendar className="h-3.5 w-3.5" />
                Calendar
              </button>
            </nav>
          )}

          <div
            className={`ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 ${
              onScrollSection ? "md:ml-1" : ""
            }`}
          >
            {/* Mobile-only icon Calendar button on landing page (40x40px), or all non-landing pages */}
            <button
              type="button"
              onClick={() => setCalendarOpen(true)}
              aria-label="Open calendar"
              title="Calendar"
              className={`btn-secondary h-10 w-10 shrink-0 rounded-full p-0 sm:h-auto sm:w-auto sm:px-3 sm:py-1.5 sm:text-[13px] ${
                onScrollSection ? "br-cal-mobile-only md:hidden" : "inline-flex"
              }`}
            >
              <Calendar className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Calendar</span>
            </button>

            {rightSlot}
            <ThemeToggle />

            {showWorkspaceCta && (
              <Link
                href="/workspace"
                aria-label="Open workspace"
                title="Open workspace"
                className="btn-primary h-10 w-10 shrink-0 whitespace-nowrap p-0 no-underline sm:h-auto sm:w-auto sm:px-4 sm:py-2 sm:text-[13.5px]"
              >
                <Rocket className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Open workspace</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <CalendarModal open={calendarOpen} onClose={() => setCalendarOpen(false)} />
    </>
  );
}
