import type { ImageMetadata } from "astro";

/**
 * Foto's van Gligor. Zet ze in src/assets/ (jpg, jpeg, png of webp) en bouw de
 * site opnieuw; Astro maakt er vanzelf kleine AVIF/WebP-versies van.
 * - gligor-echt.jpg: portret in de hero.
 * - gligor-over-mij.jpg: foto bij "Over mij". Ontbreekt die, dan wordt
 *   gligor-echt.jpg gebruikt, en anders staat er geen foto.
 */
const real = import.meta.glob<{ default: ImageMetadata }>("../assets/gligor-echt.{jpg,jpeg,png,webp}", { eager: true });
const about = import.meta.glob<{ default: ImageMetadata }>("../assets/gligor-over-mij.{jpg,jpeg,png,webp}", { eager: true });

export const realPhoto: ImageMetadata | null = Object.values(real)[0]?.default ?? null;
export const aboutPhoto: ImageMetadata | null = Object.values(about)[0]?.default ?? realPhoto;
