/**
 * Shared CSS for the browse surfaces (nav, hero, shelves, feed). React 19 hoists and de-duplicates
 * <style href precedence>, so any component may render this; it is emitted once.
 * Colours here come only from the design tokens in globals.css.
 */
const CSS = `
:root{--topnav-h:6.25rem;--bottomnav-h:calc(4.75rem + env(safe-area-inset-bottom))}
@media (min-width:768px){:root{--topnav-h:4rem}}

@keyframes ts-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes ts-progress{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes ts-kb{from{transform:scale(1.03) translate3d(0,0,0)}to{transform:scale(1.13) translate3d(-1.6%,-1.2%,0)}}
@keyframes ts-pop{from{opacity:0;transform:translateY(-6px) scale(.97)}to{opacity:1;transform:none}}
@keyframes ts-sheet{from{transform:translateY(100%)}to{transform:none}}
@keyframes ts-fade{from{opacity:0}to{opacity:1}}
@keyframes ts-wiggle{0%,100%{transform:rotate(0)}25%{transform:rotate(-18deg)}60%{transform:rotate(14deg)}}
@keyframes ts-pop-like{0%{transform:scale(1)}40%{transform:scale(1.35)}100%{transform:scale(1)}}
@keyframes ts-flash{0%{opacity:0;transform:scale(.7)}30%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.15)}}

.ts-rise{animation:ts-rise .7s var(--ease) both}
.ts-progress{transform-origin:left center;animation:ts-progress var(--dur,7s) linear forwards}
.ts-pop{animation:ts-pop .22s var(--ease) both;transform-origin:top right}
.ts-sheet{animation:ts-sheet .38s cubic-bezier(.32,.72,0,1) both}
.ts-fade{animation:ts-fade .25s ease both}
.ts-wiggle{animation:ts-wiggle .5s ease}
.ts-like-pop{animation:ts-pop-like .35s var(--ease)}
.ts-flash{animation:ts-flash .6s var(--ease) forwards}
@media (prefers-reduced-motion:no-preference){.ts-kb{animation:ts-kb 16s ease-out forwards}}

/* chips used in scrollers: no backdrop blur per chip (the container carries the glass) */
.ts-chip{display:inline-flex;align-items:center;gap:.4rem;min-height:38px;padding:.3rem 1rem;border-radius:9999px;font-size:.875rem;font-weight:500;white-space:nowrap;color:var(--fg);background:var(--surface);border:1px solid var(--border);transition:background-color .2s var(--ease),border-color .2s var(--ease),color .2s var(--ease),transform .2s var(--ease)}
@media (pointer:coarse){.ts-chip{min-height:44px}}
@media (hover:hover){.ts-chip:hover{background:var(--surface-2)}}
.ts-chip:active{transform:scale(.97)}
.ts-chip[data-active="true"]{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}

/* ranked Top 10 numerals: outlined, transparent fill */
.ts-numeral{font-family:var(--f-display),Georgia,serif;font-weight:700;line-height:.74;letter-spacing:-.06em;color:transparent;-webkit-text-stroke:2px color-mix(in srgb,var(--fg) 42%,transparent);transition:-webkit-text-stroke-color .3s var(--ease),transform .35s var(--ease);user-select:none}
@media (hover:hover){.group:hover .ts-numeral,.group:focus-visible .ts-numeral{-webkit-text-stroke-color:var(--accent);transform:translateX(-4px)}}

/* edge fade for horizontally scrolling rails */
.ts-fade-r{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 3rem),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 3rem),transparent)}
.ts-fade-l{-webkit-mask-image:linear-gradient(270deg,#000 calc(100% - 3rem),transparent);mask-image:linear-gradient(270deg,#000 calc(100% - 3rem),transparent)}
.ts-fade-lr{-webkit-mask-image:linear-gradient(90deg,transparent,#000 3rem,#000 calc(100% - 3rem),transparent);mask-image:linear-gradient(90deg,transparent,#000 3rem,#000 calc(100% - 3rem),transparent)}

.ts-caption{background:color-mix(in srgb,var(--bg-solid) 80%,transparent);border:1px solid var(--glass-border);box-shadow:inset 0 1px 0 var(--glass-highlight)}
@media (hover:hover){.ts-caption-blur{-webkit-backdrop-filter:blur(14px) saturate(1.4);backdrop-filter:blur(14px) saturate(1.4);background:color-mix(in srgb,var(--bg-solid) 66%,transparent)}}
.ts-search:focus-within{border-color:var(--accent);box-shadow:0 0 0 3px rgb(var(--tint-a)/.25),inset 0 1px 0 var(--glass-highlight)}
.ts-bare{background:transparent}
.ts-bare:focus-visible{outline:none;border-radius:0}
.ts-menu-solid{background:color-mix(in srgb,var(--bg-solid) 92%,transparent)}
`;

export default function BrowseStyles() {
  return (
    <style href="ts-browse" precedence="default">
      {CSS}
    </style>
  );
}
