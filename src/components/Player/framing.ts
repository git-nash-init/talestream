/**
 * Pure framing math (client and server safe): where to place a video inside a frame so the real picture
 * (black bars excluded) fits it. Shared by the player and the home-page hero.
 */
export interface Picture {
  w: number;
  h: number;
  x: number;
  y: number;
  cw: number;
  ch: number;
}

export const DEFAULT_VIDEO_CSS = "width:100%;height:100%;display:block;object-fit:contain;background:#000";

/**
 * cssText for the <video> element inside a frame of `fw` x `fh` px.
 *  - "fill": the picture covers the frame (edges cropped)
 *  - "fit": the whole picture is visible, but it still fills the frame when the shapes already match
 * Without picture data it falls back to plain object-fit.
 */
export function pictureCss(fw: number, fh: number, pic: Picture | null, fit: "fit" | "fill"): string {
  if (!pic) return `${DEFAULT_VIDEO_CSS};object-fit:${fit === "fill" ? "cover" : "contain"}`;
  const matches = Math.abs(Math.log(pic.cw / pic.ch / (fw / fh))) < 0.3;
  const scale = fit === "fill" || matches ? Math.max(fw / pic.cw, fh / pic.ch) : Math.min(fw / pic.cw, fh / pic.ch);
  const left = fw / 2 - (pic.x + pic.cw / 2) * scale;
  const top = fh / 2 - (pic.y + pic.ch / 2) * scale;
  return `position:absolute;max-width:none;display:block;background:#000;object-fit:fill;width:${pic.w * scale}px;height:${pic.h * scale}px;left:${left}px;top:${top}px`;
}
