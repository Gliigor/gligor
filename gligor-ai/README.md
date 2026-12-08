# gligor.ai

The one-page landing site for **Gligor.ai**: AI help for small businesses. €250 once, €100 per month, plus the client's own AI subscription (about €20 per user, paid to the provider).
It's a static Astro and Tailwind CSS site, written in Dutch. There's no backend. The only
external service is the Cal.com booking embed, which loads only when a visitor scrolls near it.

It lives in its own folder, separate from the gligor.xyz site at the repository root.

## Run it

Requires Node 22.23.4 or newer.

```bash
cd gligor-ai
npm install
npm run dev        # http://localhost:4321
npm run build      # static output in dist/
npm run preview    # serve dist/ locally
```

## Fill in before going live

Everything personal lives in **`src/config.ts`**:

| What | Where |
| --- | --- |
| Cal.com link (`CAL_LINK`, e.g. `gligor/kennismaking`) | `src/config.ts` |
| E-mail, WhatsApp number, LinkedIn URL | `src/config.ts` → `CONTACT` |
| Business name, address, KvK-nummer, btw-id | `src/config.ts` → `BUSINESS` |
| Personal sentence in "Over mij" (empty = hidden) | `src/config.ts` → `ABOUT_PERSONAL_LINE` |
| Prices (`START_FEE`, `PRICE_PER_MONTH`, `AI_SUBSCRIPTION_PER_USER`) | `src/config.ts` |
| Photos | **`src/assets/gligor-echt.jpg`** (hero portrait) and **`src/assets/gligor-over-mij.jpg`** ("Over mij"; falls back to the hero photo) |
| Steps in "Over mij" | `src/config.ts` → `ABOUT_FLOW` |
| Privacy statement and terms (draft texts) | `src/pages/privacyverklaring.astro`, `src/pages/algemene-voorwaarden.astro` |

There is no placeholder photo. Without `src/assets/gligor-echt.jpg` the hero is a text layout and
"Over mij" has no image. Adding the file is enough: the hero and "Over mij" pick it up on the next
build (`src/lib/photo.ts`). It goes in `src/assets/` (not `public/`) so Astro can turn it into small
AVIF/WebP versions automatically. A large photo straight from the camera is fine.

In Cal.com, create a 30-minute event type whose link matches `CAL_LINK`.

**Time format and language of the booking calendar.** Cal.com has no supported embed option to force
24-hour times or a language (checked in the Cal.com source, see the comment in `src/scripts/cal.ts`).
The calendar follows the visitor's browser: a Dutch browser shows Dutch and 24-hour times. If you are
logged in to Cal.com yourself, it uses your account language. The Booking form labels (such as
"Additional notes") can be set in Dutch per event type in Cal.com, and then show for every visitor.

## Tests

`npm test` runs the calculator tests (`tests/`, plain `node --test`, no extra dependencies).

## Prepared for later (hidden)

- **Trust section** (tool logos, certificates, testimonials): fill the lists in
  `src/components/Trust.astro` and set `SHOW_TRUST_SECTION = true`.

## Logo, favicon and share image

- `scripts/build-logo.mjs` builds the wordmark "gligor.ai" from DM Sans Italic (Bold) as plain SVG paths,
  with ".ai" in green. It writes `src/components/logo-data.json`, `public/logo.svg` (standalone, for e-mail
  signatures and documents) and `public/favicon.svg`.
- `scripts/generate-assets.mjs` (`npm run assets`) renders `og-image.png`, the PNG icons and `favicon.ico`.
  It needs Playwright with Chromium.

## Structure

```
src/config.ts            all placeholders and feature flags
src/pages/index.astro    page order of all sections
src/components/          one component per section (Hero, PainPoints, Demo, Services,
                         Calculator, Pricing, Steps, About, Trust, Faq, Booking, Footer)
src/scripts/             browser logic: demo animation, calculator, Cal.com loader, scroll reveal
src/styles/global.css    colours, font, shared styles, animations
```

Notes:
- Scroll animations use IntersectionObserver and switch off under `prefers-reduced-motion`.
  Without JavaScript, all content stays visible.
- The clips under "Herken je dit?" (`src/components/Clips.astro` + `src/scripts/clips.ts`) are CSS/JS
  animations, not video files. Each clip is a timeline of steps (`s1`, `s2`, …, `fin`) in `clips.ts`; the
  CSS does the movement (transform and opacity only). The HTML already contains the end frame of clip 0, so
  the player is never empty. Tap or Space pauses, arrow keys and the dots pick a clip. With
  `prefers-reduced-motion` the clips play as calm crossfades. For screenshots, open the page with
  `?clips-debug` and call `__clips.seek(clipIndex, ms)` in the console.
- The font is self-hosted (no Google Fonts request), and there are no cookies or trackers.
- Calculator: `monthly = hours/week × 4.33 × rate × people`, `net = monthly − 100`,
  `break-even hours = 100 / rate`.

## Deploy

Any static host works. On Vercel, for example:
1. Import this repository as a new project and set **Root Directory** to `gligor-ai`
   (Astro is detected automatically: build `npm run build`, output `dist`).
2. Add the domain `gligor.ai` under Project → Settings → Domains.

Netlify and Cloudflare Pages work the same way (base directory `gligor-ai`, publish `dist`).
