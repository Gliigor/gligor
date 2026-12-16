// The frog faces from Pepebo (src/pepebo/faces), shared by every card game:
// one face per number 1–12, the happy one for wilds and the open-mouth logo.
import f1 from "@/pepebo/faces/1.webp";
import f2 from "@/pepebo/faces/2.webp";
import f3 from "@/pepebo/faces/3.webp";
import f4 from "@/pepebo/faces/4.webp";
import f5 from "@/pepebo/faces/5.webp";
import f6 from "@/pepebo/faces/6.webp";
import f7 from "@/pepebo/faces/7.webp";
import f8 from "@/pepebo/faces/8.webp";
import f9 from "@/pepebo/faces/9.webp";
import f10 from "@/pepebo/faces/10.webp";
import f11 from "@/pepebo/faces/11.webp";
import f12 from "@/pepebo/faces/12.webp";
import wild from "@/pepebo/faces/wild.webp";
import logo from "@/pepebo/faces/logo.webp";

const NUMBERED = [f1, f2, f3, f4, f5, f6, f7, f8, f9, f10, f11, f12];

/** The face for a number: 1–12 get their own, anything else wraps around. */
export const faceFor = (n: number) => NUMBERED[(((n - 1) % 12) + 12) % 12];
export const WILD_FACE = wild;
export const LOGO_FACE = logo;
