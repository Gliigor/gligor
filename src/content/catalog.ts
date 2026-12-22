import type { LucideIcon } from "lucide-react";
import { Calculator, FileSpreadsheet, FileText, Flame, Gamepad2, Swords, Wallet } from "lucide-react";

/**
 * What the landing lists, sorted into tools and games. Pages that exist but
 * aren't listed (Lead Automation, Vee) keep their routes.
 */
export interface CatalogItem {
  title: string;
  hook: string;
  /** Hash route or absolute URL. */
  href: string;
  icon: LucideIcon;
  tags: string[];
  badge?: string;
}

export const tools: CatalogItem[] = [
  {
    title: "Net Worth Tracker",
    hook: "Assets and debts with live stock and crypto prices. No account.",
    href: "#/net-worth",
    icon: Wallet,
    tags: ["Finance", "Live prices"],
  },
  {
    title: "Budget Maker",
    hook: "Plan your month before it happens. Saves in your browser.",
    href: "#/budget-maker",
    icon: Calculator,
    tags: ["Finance"],
  },
  {
    title: "CSV Dashboard",
    hook: "Drop in a BUNQ or ING export and see where your money goes.",
    href: "#/csv-dashboard",
    icon: FileSpreadsheet,
    tags: ["Finance", "Charts"],
  },
  {
    title: "FIRE Calculator",
    hook: "When can you stop working? Dutch Box 3 tax built in.",
    href: "#/fire-calculator",
    icon: Flame,
    tags: ["Finance", "NL"],
  },
  {
    title: "Offerte Generator",
    hook: "A clean quote in three steps, ready to send.",
    href: "#/offerte-generator",
    icon: FileText,
    tags: ["Business", "NL"],
  },
];

export const featuredGame: CatalogItem = {
  title: "Pepetle",
  hook: "Numbered runs of tiny puzzles. Race a friend: same puzzles, best time wins.",
  href: "#/pepetle",
  icon: Swords,
  tags: ["Race", "Puzzles", "2 players"],
  badge: "New",
};

/** Every frog game is played from the one lobby; the games themselves aren't listed. */
export const games: CatalogItem[] = [
  {
    title: "Frog games",
    hook: "One lobby for Pepo, Pepe Punch, Pepe Splash, Pepe Roll, Pepe 7, Pepebo, Pepudo and Pepala. Join once and let the host pick, or play against bots.",
    href: "#/play",
    icon: Gamepad2,
    tags: ["Lobby", "Up to 8 players", "Bots"],
    badge: "New",
  },
];

