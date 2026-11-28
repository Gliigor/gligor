import type { ImageMetadata } from "astro";

/**
 * De echte foto, als die er is. Zet een portretfoto (ongeveer 4:5) in
 * src/assets/gligor-echt.jpg (of .jpeg/.png/.webp) en bouw de site opnieuw:
 * de hero en "Over mij" tonen hem dan vanzelf. Zonder foto tonen ze geen beeld.
 */
const files = import.meta.glob<{ default: ImageMetadata }>("../assets/gligor-echt.{jpg,jpeg,png,webp}", { eager: true });

export const realPhoto: ImageMetadata | null = Object.values(files)[0]?.default ?? null;
