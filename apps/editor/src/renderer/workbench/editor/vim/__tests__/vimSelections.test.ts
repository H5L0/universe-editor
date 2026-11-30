/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Universe Editor Authors. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from 'vitest'
import type { VimEditor, VimEditorSelection, VimPosition, VimRange } from '../vimTypes.js'
import {
  caretSelection,
  dedupePositions,
  isNonEmptySelection,
  multiCursorKind,
  normalizeCharRanges,
  rangeSelection,
  rangesToSelections,
  readSelections,
  selectionCaret,
  selectionRange,
} from '../vimSelections.js'

function selection(
  startLine: number,
  startColumn: number,
  endLine = startLine,
  endColumn = startColumn,
  caret?: VimPosition,
): VimEditorSelection {
  const anchor = { line: startLine, column: startColumn }
  const active = caret ?? { line: endLine, column: endColumn }
  return {
    startLineNumber: Math.min(startLine, endLine),
    startColumn: startLine === endLine ? Math.min(startColumn, endColumn) : startColumn,
    endLineNumber: Math.max(startLine, endLine),
    endColumn: startLine === endLine ? Math.max(startColumn, endColumn) : endColumn,
    selectionStartLineNumber: anchor.line,
    selectionStartColumn: anchor.column,
    positionLineNumber: active.line,
    positionColumn: active.column,
  }
}

function range(
  startLine: number,
  startColumn: number,
  endLine: number,
  endColumn: number,
): VimRange {
  return { startLineNumber: startLine, startColumn, endLineNumber: endLine, endColumn }
}

describe('readSelections', () => {
  it('treats a missing selection list as empty and passes the live one through', () => {
    const empty = { getSelections: () => null } as unknown as VimEditor
    expect(readSelections(empty)).toEqual([])
    const live = [selection(1, 1)]
    const editor = { getSelections: () => live } as unknown as VimEditor
    expect(readSelections(editor)).toBe(live)
  })
})

describe('selectionCaret / selectionRange', () => {
  it('reads the moving end, not the anchor', () => {
    const backwards = selection(1, 3, 1, 1, { line: 1, column: 1 })
    expect(selectionCaret(backwards)).toEqual({ line: 1, column: 1 })
  })

  it('normalizes a reversed range', () => {
    expect(selectionRange(range(2, 4, 1, 2))).toEqual(range(1, 2, 2, 4))
  })

  it('recognizes empty and non-empty selections', () => {
    expect(isNonEmptySelection(range(1, 1, 1, 1))).toBe(false)
    expect(isNonEmptySelection(range(1, 1, 1, 2))).toBe(true)
    expect(isNonEmptySelection(range(1, 2, 2, 1))).toBe(true)
  })
})

describe('multiCursorKind', () => {
  it('derives none / carets / selections from Monaco selections', () => {
    expect(multiCursorKind([])).toBe('none')
    expect(multiCursorKind([selection(1, 1)])).toBe('none')
    expect(multiCursorKind([selection(1, 1), selection(2, 1)])).toBe('carets')
    expect(multiCursorKind([selection(1, 1, 1, 4)])).toBe('selections')
    expect(multiCursorKind([selection(1, 1), selection(2, 1, 2, 4)])).toBe('selections')
  })
})

describe('selection construction', () => {
  it('builds a caret with every field on the same position', () => {
    expect(caretSelection({ line: 3, column: 5 })).toEqual({
      startLineNumber: 3,
      startColumn: 5,
      endLineNumber: 3,
      endColumn: 5,
      selectionStartLineNumber: 3,
      selectionStartColumn: 5,
      positionLineNumber: 3,
      positionColumn: 5,
    })
  })

  it('builds a range with the anchor at the start and the caret at the end', () => {
    expect(rangeSelection(range(2, 4, 1, 2))).toEqual({
      startLineNumber: 1,
      startColumn: 2,
      endLineNumber: 2,
      endColumn: 4,
      selectionStartLineNumber: 1,
      selectionStartColumn: 2,
      positionLineNumber: 2,
      positionColumn: 4,
    })
  })

  it('maps every range to a selection', () => {
    const selections = rangesToSelections([range(1, 1, 1, 3), range(2, 1, 2, 2)])
    expect(selections.map(selectionCaret)).toEqual([
      { line: 1, column: 3 },
      { line: 2, column: 2 },
    ])
  })
})

describe('dedupePositions', () => {
  it('keeps the first occurrence and its order', () => {
    expect(
      dedupePositions([
        { line: 2, column: 1 },
        { line: 1, column: 4 },
        { line: 2, column: 1 },
        { line: 1, column: 4 },
      ]),
    ).toEqual([
      { line: 2, column: 1 },
      { line: 1, column: 4 },
    ])
  })
})

describe('normalizeCharRanges', () => {
  it('sorts ranges in document order', () => {
    expect(normalizeCharRanges([range(2, 1, 2, 2), range(1, 3, 1, 5)])).toEqual([
      range(1, 3, 1, 5),
      range(2, 1, 2, 2),
    ])
  })

  it('merges truly overlapping ranges across lines', () => {
    expect(normalizeCharRanges([range(1, 2, 2, 1), range(1, 5, 3, 2)])).toEqual([range(1, 2, 3, 2)])
  })

  it('keeps adjacent ranges separate but absorbs contained and duplicate ones', () => {
    expect(normalizeCharRanges([range(1, 1, 1, 3), range(1, 3, 1, 5)])).toEqual([
      range(1, 1, 1, 3),
      range(1, 3, 1, 5),
    ])
    expect(normalizeCharRanges([range(1, 1, 1, 10), range(1, 3, 1, 5)])).toEqual([
      range(1, 1, 1, 10),
    ])
    expect(normalizeCharRanges([range(1, 1, 1, 3), range(1, 1, 1, 3)])).toEqual([range(1, 1, 1, 3)])
  })

  it('extends when two ranges share a start', () => {
    expect(normalizeCharRanges([range(1, 3, 1, 4), range(1, 3, 1, 8)])).toEqual([range(1, 3, 1, 8)])
  })

  it('drops empty ranges and normalizes reversed ones', () => {
    expect(normalizeCharRanges([range(1, 1, 1, 1), range(2, 4, 2, 2)])).toEqual([range(2, 2, 2, 4)])
  })
})
