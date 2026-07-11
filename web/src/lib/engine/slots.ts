/**
 * The 30-minute block grid and the store's operating window.
 * Blocks are indices 0–47; `[startBlock, endBlock)` is half-open.
 */

import { BLOCK_MINUTES, BLOCKS_PER_DAY, DAYS_PER_WEEK, parseHHmm } from "@/lib/dates";
import type { EngineStore } from "@/lib/engine/types";

export interface OpenWindow {
  startBlock: number;
  /** Exclusive; 48 when the store closes at midnight. */
  endBlock: number;
}

/** The store's daily operating window, in block coordinates. */
export function openWindowOf(store: EngineStore): OpenWindow {
  const openMinutes = parseHHmm(store.openTime);
  const closeMinutes = parseHHmm(store.closeTime);
  const startBlock = Math.floor(openMinutes / BLOCK_MINUTES);
  // "00:00" as a closing time means "end of day", not "no opening hours".
  const endBlock =
    closeMinutes === 0 ? BLOCKS_PER_DAY : Math.ceil(closeMinutes / BLOCK_MINUTES);
  return { startBlock, endBlock: Math.max(startBlock, endBlock) };
}

export function openBlocks(window: OpenWindow): number[] {
  const blocks: number[] = [];
  for (let b = window.startBlock; b < window.endBlock; b++) blocks.push(b);
  return blocks;
}

export function isOpen(window: OpenWindow, blockIndex: number): boolean {
  return blockIndex >= window.startBlock && blockIndex < window.endBlock;
}

/** Number of blocks in a shift of `minutes` length, at least one. */
export function minutesToBlocks(minutes: number): number {
  return Math.max(1, Math.ceil(minutes / BLOCK_MINUTES));
}

export function blocksToHours(blocks: number): number {
  return (blocks * BLOCK_MINUTES) / 60;
}

/** A fresh 7×48 grid filled with `value`. */
export function emptyGrid<T>(value: T): T[][] {
  return Array.from({ length: DAYS_PER_WEEK }, () =>
    Array.from({ length: BLOCKS_PER_DAY }, () => value),
  );
}

/**
 * Shift label derived from when the shift starts — mirrors the naming the
 * prototype uses on its cards ("Opening", "Midday", "Closing").
 */
export function roleLabelForBlock(startBlock: number): string {
  if (startBlock < parseHHmm("11:00") / BLOCK_MINUTES) return "Opening";
  if (startBlock >= parseHHmm("16:00") / BLOCK_MINUTES) return "Closing";
  return "Midday";
}
