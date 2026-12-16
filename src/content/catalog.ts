import type { LucideIcon } from "lucide-react";
import { Calculator, Dice5, Egg, FileSpreadsheet, FileText, Flame, Gamepad2, Layers, Spade, Swords, Wallet, Zap } from "lucide-react";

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

export const games: CatalogItem[] = [
  {
    title: "Frog games lobby",
    hook: "One room for every game. Everyone joins once, the host picks what to play.",
    href: "#/play",
    icon: Gamepad2,
    tags: ["Multiplayer", "All games"],
    badge: "New",
  },
  {
    title: "Pepo",
    hook: "Match the colour or the number, shout Pepo, fire the Lily Cannon.",
    href: "#/pepo",
    icon: Zap,
    tags: ["2–6 players", "Extreme", "Bots"],
    badge: "New",
  },
  {
    title: "Pepudo",
    hook: "Liar's dice with frogs. Bluff it out with a room link.",
    href: "#/pepudo",
    icon: Dice5,
    tags: ["Multiplayer", "Bots"],
  },
  {
    title: "Pepebo",
    hook: "Empty your stock pile first. Pepes are wild.",
    href: "#/pepebo",
    icon: Layers,
    tags: ["2–4 players", "Bots"],
  },
  {
    title: "Pepe 7",
    hook: "Hit or stay. Seven different numbers wins the round.",
    href: "#/pepe7",
    icon: Spade,
    tags: ["2–6 players", "Bots"],
  },
  {
    title: "Pepala",
    hook: "Mancala in the pond. Feed your frog, gulp their eggs.",
    href: "#/pepala",
    icon: Egg,
    tags: ["1v1", "Bots"],
  },
];
