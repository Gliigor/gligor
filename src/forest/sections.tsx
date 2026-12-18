import { CSSProperties, ReactNode } from "react";
import { ArrowRight, CalendarDays, Flag, Github, Mail, Snowflake, Sparkles, Swords, Timer, Trophy, Users } from "lucide-react";
import { CatalogItem, featuredGame, games, tools } from "@/content/catalog";

export const SECTIONS = [
  { id: "home", label: "Home" },
  { id: "pepetle", label: "Pepetle" },
  { id: "rally", label: "Pepe Rally" },
  { id: "games", label: "Games" },
  { id: "tools", label: "Tools" },
  { id: "contact", label: "Contact" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

export const XIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

/** Staggered reveal: children fade up as the camera arrives at their section. */
const rise = (i: number) => ({ ["--i" as string]: i }) as CSSProperties;

function Card({ item, i, compact = false }: { item: CatalogItem; i: number; compact?: boolean }) {
  const Icon = item.icon;
  return (
    <a href={item.href} className="fx-rise fx-card group" style={rise(i)}>
      <span className="fx-card-icon" aria-hidden>
        <Icon size={compact ? 18 : 20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="fx-card-title">{item.title}</span>
          {item.badge && <span className="fx-badge">{item.badge}</span>}
        </span>
        <span className="fx-card-hook">{item.hook}</span>
      </span>
      <ArrowRight size={16} className="fx-card-arrow" aria-hidden />
    </a>
  );
}

function Heading({ eyebrow, title, children, i = 0 }: { eyebrow: string; title: string; children?: ReactNode; i?: number }) {
  return (
    <header className="mb-5 text-center sm:mb-7">
      <p className="fx-rise gx-eyebrow" style={rise(i)}>
        {eyebrow}
      </p>
      <h2 className="fx-rise fx-h2" style={rise(i + 1)}>
        {title}
      </h2>
      {children && (
        <p className="fx-rise fx-lead" style={rise(i + 2)}>
          {children}
        </p>
      )}
    </header>
  );
}

export function HomeSection({ onExplore }: { onExplore?: () => void }) {
  return (
    <div className="fx-section-inner text-center">
      <p className="fx-rise gx-eyebrow" style={rise(0)}>
        Welcome, wanderer
      </p>
      <h1 className="fx-rise fx-h1" style={rise(1)}>
        Gligor Jancev
      </h1>
      <p className="fx-rise fx-lead !max-w-lg" style={rise(2)}>
        I build tools I actually use, and games to play with friends. Wander along the stream to find them.
      </p>
      <div className="fx-rise mt-7 flex flex-wrap justify-center gap-3" style={rise(3)}>
        <a href="#/pepetle" className="gx-btn gx-btn-primary">
          <Swords size={18} aria-hidden /> Play Pepetle
        </a>
        {onExplore && (
          <button type="button" className="gx-btn gx-btn-ghost" onClick={onExplore}>
            Explore the forest <ArrowRight size={16} aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}

export function PepetleSection() {
  return (
    <div className="fx-section-inner">
      <div className="fx-rise fx-feature" style={rise(0)}>
        <p className="gx-eyebrow flex items-center justify-center gap-2">
          <Sparkles size={14} aria-hidden /> New · featured game
        </p>
        <h2 className="fx-h2 mt-2">Pepetle</h2>
        <p className="fx-lead">
          Numbered runs of tiny puzzles: words, a mini crossword, mines, angles, queens, mini sudoku and more. Work through run #1, #2, #3… or send a friend the
          link: same puzzles, same order, best time wins.
        </p>
        <ul className="mt-5 flex flex-wrap justify-center gap-2 text-sm">
          <li className="fx-pill">
            <Timer size={14} aria-hidden /> 30–60s per puzzle
          </li>
          <li className="fx-pill">
            <Users size={14} aria-hidden /> Race a friend
          </li>
          <li className="fx-pill">Clean solve = time off</li>
        </ul>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a href="#/pepetle" className="gx-btn gx-btn-primary">
            <Swords size={18} aria-hidden /> Pick a run
          </a>
          <a href="#/pepetle/play/wordle" className="gx-btn gx-btn-ghost">
            Practice a puzzle
          </a>
        </div>
      </div>
    </div>
  );
}

export function RallySection() {
  return (
    <div className="fx-section-inner">
      <div className="fx-rise fx-feature" style={rise(0)}>
        <p className="gx-eyebrow flex items-center justify-center gap-2">
          <Snowflake size={14} aria-hidden /> New · daily race
        </p>
        <h2 className="fx-h2 mt-2">Pepe Rally</h2>
        <p className="fx-lead">
          A new snowy track every day. Paint your car, drive with W A S D and chase the fastest time. Everyone races the same track, so you can watch the #1 run
          and try to beat it.
        </p>
        <ul className="mt-5 flex flex-wrap justify-center gap-2 text-sm">
          <li className="fx-pill">
            <CalendarDays size={14} aria-hidden /> New track daily
          </li>
          <li className="fx-pill">
            <Timer size={14} aria-hidden /> About 40 s a run
          </li>
          <li className="fx-pill">
            <Trophy size={14} aria-hidden /> Daily leaderboard
          </li>
        </ul>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a href="#/rally" className="gx-btn gx-btn-primary">
            <Flag size={18} aria-hidden /> Race today's track
          </a>
        </div>
      </div>
    </div>
  );
}

export function ToolsSection() {
  return (
    <div className="fx-section-inner">
      <Heading eyebrow="The workshop" title="Tools">
        Built because I needed them. Everything runs in your browser.
      </Heading>
      <div className="fx-grid">
        {tools.map((t, i) => (
          <Card key={t.title} item={t} i={i + 2} compact />
        ))}
      </div>
    </div>
  );
}

export function GamesSection() {
  return (
    <div className="fx-section-inner">
      <Heading eyebrow="The glade" title="Games">
        Open the lobby, share one code with your friends, and pick a game together.
      </Heading>
      <div className="fx-grid fx-grid-games">
        <div className="fx-featured-wrap">
          <Card item={featuredGame} i={2} />
        </div>
        {games.map((g, i) => (
          <div key={g.title} className="fx-featured-wrap">
            <Card item={g} i={i + 3} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ContactSection() {
  return (
    <div className="fx-section-inner text-center">
      <Heading eyebrow="The lantern by the pond" title="Say hi">
        I'm Gligor, a developer in the Netherlands. I build practical tools in TypeScript and React, starting with problems of my own.
      </Heading>
      <div className="fx-rise flex flex-wrap justify-center gap-3" style={rise(3)}>
        <a href="mailto:gligor@jancev.com" className="gx-btn gx-btn-primary">
          <Mail size={18} aria-hidden /> gligor@jancev.com
        </a>
      </div>
      <div className="fx-rise mt-5 flex justify-center gap-4 text-gx-muted" style={rise(4)}>
        <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="fx-icon-link" aria-label="GitHub">
          <Github size={20} aria-hidden />
        </a>
        <a href="https://x.com" target="_blank" rel="noopener noreferrer" className="fx-icon-link" aria-label="X">
          <XIcon size={18} />
        </a>
      </div>
      <p className="fx-rise mt-8 text-xs tracking-widest text-gx-muted/70" style={rise(5)}>
        © {new Date().getFullYear()} gligor.xyz
      </p>
    </div>
  );
}

export const SECTION_VIEWS: Record<SectionId, (p: { onExplore?: () => void }) => JSX.Element> = {
  home: HomeSection,
  pepetle: PepetleSection,
  rally: RallySection,
  games: GamesSection,
  tools: ToolsSection,
  contact: ContactSection,
};
