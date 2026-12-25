"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type ThemeMode = "light" | "dark";

export function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const current = document.documentElement.dataset.theme;
    setMode(current === "dark" ? "dark" : "light");
  }, []);

  function apply(next: ThemeMode) {
    setMode(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("br-theme", next);
    } catch {}
  }

  return (
    <div
      className="br-theme-toggle no-print"
      role="group"
      aria-label="Colour theme"
    >
      <button
        type="button"
        onClick={() => apply("light")}
        aria-label="Light theme"
        title="Light theme"
        aria-pressed={mounted ? mode === "light" : true}
      >
        <Sun className="h-[14px] w-[14px]" />
      </button>
      <button
        type="button"
        onClick={() => apply("dark")}
        aria-label="Dark theme"
        title="Dark theme"
        aria-pressed={mounted ? mode === "dark" : false}
      >
        <Moon className="h-[14px] w-[14px]" />
      </button>
    </div>
  );
}
