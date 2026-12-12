import { ReactNode, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import ForestBackdrop from "@/forest/ForestBackdrop";
import "@/styles/forest-theme.css";
import "../gauntlet.css";
import { BASE_PATH, GAME_NAME } from "../brand";

/** The neutral play frame: same palette and type as the site, forest dimmed and blurred behind. */
export function Frame({ children, right, title = GAME_NAME }: { children: ReactNode; right?: ReactNode; title?: string }) {
  useEffect(() => {
    const prev = document.title;
    document.title = `${title} · gligor.xyz`;
    return () => {
      document.title = prev;
    };
  }, [title]);

  return (
    <div className="gx relative min-h-[100dvh] bg-gx-bg">
      <ForestBackdrop variant="calm" />
      <header className="relative z-10 mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 pt-2 pb-1.5 sm:pt-3 sm:pb-2">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-gx-muted transition hover:text-gx-text">
          <ArrowLeft size={16} aria-hidden />
          <span>
            gligor<span className="text-gx-accent">.</span>xyz
          </span>
        </Link>
        <Link to={BASE_PATH} className="font-gx-display text-lg italic tracking-tight text-gx-text">
          {GAME_NAME}
        </Link>
        <div className="flex min-w-[5rem] justify-end">{right}</div>
      </header>
      <main className="relative z-10 mx-auto w-full max-w-xl px-3 pb-12 sm:px-4">{children}</main>
    </div>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-gx-muted" role="status">
      <span className="gx-firefly-spin" aria-hidden />
      <span className="text-sm">{label}</span>
    </div>
  );
}
