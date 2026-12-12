import type { LucideIcon } from "lucide-react";
import { Bot, Calculator, Dice5, Egg, FileSpreadsheet, FileText, Flame, Layers, Spade, Swords, Wallet, Workflow } from "lucide-react";

/** Everything on gligor.xyz, sorted into tools and games. The landing page renders from this list. */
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
    title: "Lead Automation",
    hook: "Turn incoming leads into follow-ups without the busywork.",
    href: "#/lead-automation",
    icon: Workflow,
    tags: ["Business", "NL"],
  },
  {
    title: "Offerte Generator",
    hook: "A clean quote in three steps, ready to send.",
    href: "#/offerte-generator",
    icon: FileText,
    tags: ["Business", "NL"],
  },
  {
    title: "Vee",
    hook: "A friendly AI helper, still growing up.",
    href: "#/vee",
    icon: Bot,
    tags: ["AI"],
    badge: "Beta",
  },
];

export const gauntlet: CatalogItem = {
  title: "The Gauntlet",
  hook: "Race a friend through tiny puzzles. Same puzzles, best time wins.",
  href: "#/gauntlet",
  icon: Swords,
  tags: ["Race", "Puzzles", "2 players"],
  badge: "New",
};

export const games: CatalogItem[] = [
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
