/** Types shared across the presenter's helpers. */

export type Box = { x: number; y: number; width: number; height: number };
export type Point = { x: number; y: number };
export type Size = { width: number; height: number };

export type Palette = { caption: string; fill: string };

export type Overlay = { dispose(): Promise<void> };
