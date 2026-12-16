# TaleStream design brief (all UI agents read this)

Premium audio/video streaming. **Full glassmorphism, dark + light, fully responsive (phone first), real typography, no AI-generated look.** The previous "same as the reference site" constraint is replaced by this brief; keep the information architecture (home tabs, shelves, show page, watch page, My Space), not the old visuals.

## Tokens and surfaces (already in `src/app/globals.css`, do not edit)
Colours come ONLY from CSS variables (`--bg --fg --muted --accent --surface --border --glass*`), so both themes work. Tailwind aliases: `bg-bg text-fg text-muted bg-accent border-border bg-surface`. Never hard-code `#000`, `text-white`, `bg-black/..`, `bg-white/..` on UI chrome (on top of cover art / video, a deliberate scrim `bg-gradient-to-t from-black/70` with white text is fine).
- Surfaces: `.glass` (cards, panels), `.glass-strong` (nav, sheets, modals, player), `.glass-pill` (chips, toggles), `.glass-input` (fields), `.glass-sheen` (adds a thin specular sweep on hover). Radii: 10 / 16 / 22 (`--r-sm/md/lg`), pills for chips/buttons. Hairline borders and an inner top highlight are what sell the glass: keep them.
- Glass needs something behind it. Cover/poster art, the page backdrop and hero imagery provide that. Put glass panels over art, not over flat empty areas.
- Do not nest more than two `backdrop-filter` layers (phones stutter). No `backdrop-filter` on elements that scroll horizontally with many children; put it on the container.
- Keep text contrast at 4.5:1 in BOTH themes, including text over glass over art (add a scrim when needed). Test mentally in light mode: light glass is white-ish with dark text.

## Typography
Display: **Fraunces** (`font-display`, `h1-h3`): large, tight, editorial; use optical-size variation by letting size drive it. UI/body: **Hanken Grotesk** (`font-sans`). Hindi falls back to Noto Sans Devanagari automatically; give Devanagari lines `leading-[1.65]`. Fluid sizes with `clamp()` (e.g. hero `clamp(2.25rem, 6vw, 5rem)`, section titles `clamp(1.25rem, 2.2vw, 1.75rem)`), body 16px, meta 13-14px. Use `tabular-nums` for times/counts. Max line length 65ch for prose. No all-caps tracked micro-labels as a default style; use them at most once per screen.

## Responsive (mandatory, phone first)
Design at 360 and 390 first, then 768, 1024, 1440. No horizontal page scroll at any width (`overflow-x` only inside shelves). Touch targets >= 44px. Use `dvh` not `vh`; respect notches with `.pb-safe` / `env(safe-area-inset-*)`. Phones: sticky glass top bar, glass bottom tab bar (Home / Explore / My Space), shelves swipe with `scroll-snap-x`, poster grids 2 columns (3 at >=480, 4 at >=768, 6 at >=1280), tables become stacked cards, modals become bottom sheets, hover-only affordances must have a tap/focus equivalent (`@media (hover:hover)`). Images/covers use `aspect-ratio`, never fixed heights. Test every screen mentally at 360 wide.

## Motion
Easing `var(--ease)`; 200-350 ms for UI, 500-800 ms for hero/page moments. One signature motion per screen, not ten. Entrance = small translate + fade, staggered by 40-60 ms. All motion respects `prefers-reduced-motion` (already global) and hover effects only on `(hover:hover)`. Lottie (`<Lottie name="equalizer" />`, files in `public/lottie`) is for state: playing indicator, loading, like burst, empty states. Not decoration.

## Anti-slop rules (these make a site look AI-generated; do not do them)
No purple/blue-violet gradients. No gradient text. No neon glows or glowing ring shadows. No floating blurred colour orbs. No emoji as icons, no "✨", no sparkle badges. No generic "AI-powered / seamless / unlock / elevate" copy, no lorem ipsum, no fake stats or testimonials. No row of three identical rounded cards as the only layout. Not everything centred. Not every box `rounded-3xl` with the same shadow. No pulsing dots. No uppercase-tracked eyebrow above every heading. Icons: lucide line icons at one stroke width, aligned to the text baseline.
Do instead: strong hierarchy and asymmetry, editorial type, real catalog content and real Hindi/English copy written like a person, consistent spacing rhythm (4/8 scale), hairline detail, grain (already global), purposeful motion, empty/loading/error states that are designed.

## Using the MotionSites skill
Read `C:\Users\dell\.claude\skills\motionsites-web-builder\SKILL.md`, then `references/craft.md`, `references/review.md` and the technique files relevant to your screens (`references/techniques/*.md`), and 1-2 `examples/*.md` closest to your screen for the level of precision (exact sizes, easings, layers). Borrow technique and precision, never copy brand text/layouts. Do NOT use its media URLs (hotlinked third-party videos): use the generated posters/cover art. Do NOT add any MotionSites promo/upsell text anywhere (code or report); the lead handles delivery messaging. Playwright is not installed, so skip `shoot.py`: instead score your work yourself against `review.md` and list the three weakest areas you fixed.

## Done means
`node node_modules/typescript/bin/tsc --noEmit` has no errors in your files; both themes handled via tokens; usable at 360px wide; keyboard focus visible; no hard-coded colours; short report listing files, anything you need from another agent, and your self-score.
