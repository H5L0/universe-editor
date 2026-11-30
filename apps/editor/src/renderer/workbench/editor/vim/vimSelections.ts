/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Universe Editor Authors. All rights reserved.
 *
 *  Multi-selection helpers. Monaco's selections are the single source of truth:
 *  the Vim core derives what a key means per keystroke instead of keeping a
 *  multi-cursor mode of its own, so native gestures (`Ctrl+Shift+L`,
 *  `Ctrl+Alt+Down`, Alt+Click) need no bookkeeping.
 *--------------------------------------------------------------------------------------------*/

import {
  comparePositions,
  type MultiCursorKind,
  type VimEditor,
  type VimEditorSelection,
  type VimPosition,
  type VimRange,
  type VimSelection,
} from './vimTypes.js'

export function readSelections(editor: VimEditor): readonly VimEditorSelection[] {
  return editor.getSelections() ?? []
}

/** The moving end of a selection — where Monaco draws the caret. */
export function selectionCaret(selection: VimSelection): VimPosition {
  return { line: selection.positionLineNumber, column: selection.positionColumn }
}

/** A selection with start before end, whichever way it was dragged. */
export function selectionRange(selection: VimRange): VimRange {
  const start = { line: selection.startLineNumber, column: selection.startColumn }
  const end = { line: selection.endLineNumber, column: selection.endColumn }
  if (comparePositions(start, end) <= 0) return selection
  return {
    startLineNumber: end.line,
    startColumn: end.column,
    endLineNumber: start.line,
    endColumn: start.column,
  }
}

export function isNonEmptySelection(selection: VimRange): boolean {
  return (
    selection.startLineNumber !== selection.endLineNumber ||
    selection.startColumn !== selection.endColumn
  )
}

/**
 * `selections` wins over `carets`: one non-empty selection (a plain mouse drag)
 * already means "this text", not "a cursor that happens to have a range".
 */
export function multiCursorKind(selections: readonly VimEditorSelection[]): MultiCursorKind {
  if (selections.some(isNonEmptySelection)) return 'selections'
  return selections.length > 1 ? 'carets' : 'none'
}

export function caretSelection(position: VimPosition): VimEditorSelection {
  return {
    startLineNumber: position.line,
    startColumn: position.column,
    endLineNumber: position.line,
    endColumn: position.column,
    selectionStartLineNumber: position.line,
    selectionStartColumn: position.column,
    positionLineNumber: position.line,
    positionColumn: position.column,
  }
}

/** A selection with its anchor at the start and caret at the end. */
export function rangeSelection(range: VimRange): VimEditorSelection {
  const normalized = selectionRange(range)
  return {
    ...normalized,
    selectionStartLineNumber: normalized.startLineNumber,
    selectionStartColumn: normalized.startColumn,
    positionLineNumber: normalized.endLineNumber,
    positionColumn: normalized.endColumn,
  }
}

/** Drop repeated positions, keeping the first occurrence's order (primary cursor stays first). */
export function dedupePositions(positions: readonly VimPosition[]): VimPosition[] {
  const seen = new Set<string>()
  const unique: VimPosition[] = []
  for (const position of positions) {
    const key = `${position.line}:${position.column}`
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(position)
  }
  return unique
}

function rangeStart(range: VimRange): VimPosition {
  return { line: range.startLineNumber, column: range.startColumn }
}

function rangeEnd(range: VimRange): VimPosition {
  return { line: range.endLineNumber, column: range.endColumn }
}

function isCollapsedRange(range: VimRange): boolean {
  return !isNonEmptySelection(range)
}

function compareRanges(a: VimRange, b: VimRange): number {
  const byStart = comparePositions(rangeStart(a), rangeStart(b))
  return byStart !== 0 ? byStart : comparePositions(rangeEnd(a), rangeEnd(b))
}

/**
 * Characterwise edit ranges in document order, with true overlaps merged.
 * Adjacent ranges (the end of one is the start of the next) stay separate:
 * deleting `ab` and `cd` in `abcd` must not also swallow the boundary. Empty
 * ranges are dropped — they represent carets, not text to edit.
 */
export function normalizeCharRanges(ranges: readonly VimRange[]): VimRange[] {
  const ordered = ranges
    .map(selectionRange)
    .filter((range) => !isCollapsedRange(range))
    .sort(compareRanges)
  const merged: VimRange[] = []
  for (const range of ordered) {
    const last = merged[merged.length - 1]
    if (last === undefined) {
      merged.push(range)
      continue
    }
    if (comparePositions(rangeEnd(range), rangeEnd(last)) <= 0) continue
    if (comparePositions(rangeStart(range), rangeEnd(last)) < 0) {
      merged[merged.length - 1] = {
        startLineNumber: last.startLineNumber,
        startColumn: last.startColumn,
        endLineNumber: range.endLineNumber,
        endColumn: range.endColumn,
      }
      continue
    }
    merged.push(range)
  }
  return merged
}

export function rangesToSelections(ranges: readonly VimRange[]): VimEditorSelection[] {
  return ranges.map(rangeSelection)
}
