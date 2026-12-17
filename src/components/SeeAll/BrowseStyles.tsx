/**
 * Shared CSS for the browse surfaces (nav, hero, shelves, feed). React 19 hoists and de-duplicates
 * <style href precedence>, so any component may render this; it is emitted once.
 * Colours here come only from the design tokens in globals.css.
 */
const CSS = `
:root{--topnav-h:6.875rem;--bar-top:var(--topnav-h);--bottomnav-h:calc(4.5rem + env(safe-area-inset-bottom))}
@media (min-width:768px){:root{--bottomnav-h:0px}}
@media (min-width:1024px){:root{--topnav-h:4.75rem}}
/* scrolling down: the header is away, so bars that sit under it move up */
:root[data-nav="away"]{--bar-top:.5rem}

@keyframes ts-rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes ts-progress{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes ts-pop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
@keyframes ts-sheet{from{transform:translateY(100%)}to{transform:none}}
@keyframes ts-fade{from{opacity:0}to{opacity:1}}
@keyframes ts-pop-like{0%{transform:scale(1)}40%{transform:scale(1.25)}100%{transform:scale(1)}}
@keyframes ts-flash{0%{opacity:0;transform:scale(.8)}30%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.1)}}

.ts-rise{animation:ts-rise .5s var(--ease) both}
.ts-progress{transform-origin:left center;animation:ts-progress var(--dur,7s) linear forwards}
.ts-pop{animation:ts-pop .2s var(--ease) both;transform-origin:top right}
.ts-sheet{animation:ts-sheet .34s cubic-bezier(.32,.72,0,1) both}
.ts-fade{animation:ts-fade .2s ease both}
.ts-like-pop{animation:ts-pop-like .3s var(--ease)}
.ts-flash{animation:ts-flash .6s var(--ease) forwards}

.ts-search:focus-within{border-color:var(--accent-text);box-shadow:inset 0 0 0 1px var(--accent-text)}
.ts-bare{background:transparent}
.ts-bare:focus-visible{outline:none}
`;

export default function BrowseStyles() {
  return (
    <style href="ts-browse" precedence="default">
      {CSS}
    </style>
  );
}
