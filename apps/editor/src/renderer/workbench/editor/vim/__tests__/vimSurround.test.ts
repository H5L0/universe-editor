/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Universe Editor Authors. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from 'vitest'
import {
  VISUAL_SURROUND_KEYS,
  findVimSurroundDelimiter,
  formatVimSurroundTarget,
  isQuoteDelimiter,
  isVimSurroundDelimiter,
  surroundPairFor,
} from '../vimSurround.js'

describe('findVimSurroundDelimiter', () => {
  it('normalizes brackets, their closers and the letter aliases', () => {
    for (const key of ['(', ')', 'b']) {
      expect(findVimSurroundDelimiter(key)).toEqual({ delimiter: '(', open: '(', close: ')' })
    }
    expect(findVimSurroundDelimiter('[')).toEqual({ delimiter: '[', open: '[', close: ']' })
    expect(findVimSurroundDelimiter(']')).toEqual({ delimiter: '[', open: '[', close: ']' })
    for (const key of ['{', '}', 'B']) {
      expect(findVimSurroundDelimiter(key)).toEqual({ delimiter: '{', open: '{', close: '}' })
    }
    expect(findVimSurroundDelimiter('<')).toEqual({ delimiter: '<', open: '<', close: '>' })
    expect(findVimSurroundDelimiter('>')).toEqual({ delimiter: '<', open: '<', close: '>' })
  })

  it('maps quotes to themselves', () => {
    for (const key of ['"', "'", '`']) {
      expect(findVimSurroundDelimiter(key)).toEqual({ delimiter: key, open: key, close: key })
    }
  })

  it('rejects keys that are not delimiters', () => {
    for (const key of ['', 'a', 'x', 'S', '1', ' ']) {
      expect(findVimSurroundDelimiter(key), key).toBeUndefined()
      expect(isVimSurroundDelimiter(key), key).toBe(false)
    }
    expect(isVimSurroundDelimiter('b')).toBe(true)
  })
})

describe('surroundPairFor', () => {
  it('returns the pair of a canonical delimiter', () => {
    expect(surroundPairFor('(')).toEqual({ open: '(', close: ')' })
    expect(surroundPairFor('`')).toEqual({ open: '`', close: '`' })
  })

  it('tells quotes apart from brackets', () => {
    expect(isQuoteDelimiter('"')).toBe(true)
    expect(isQuoteDelimiter('`')).toBe(true)
    expect(isQuoteDelimiter('(')).toBe(false)
  })
})

describe('formatVimSurroundTarget', () => {
  it('renders motions with their typed character', () => {
    expect(formatVimSurroundTarget({ type: 'motion', motion: 'w' })).toBe('w')
    expect(formatVimSurroundTarget({ type: 'motion', motion: 'f', char: 'x' })).toBe('fx')
  })

  it('renders text objects and the current line', () => {
    expect(formatVimSurroundTarget({ type: 'textobject', object: 'w', around: false })).toBe('iw')
    expect(formatVimSurroundTarget({ type: 'textobject', object: '(', around: true })).toBe('a(')
    expect(formatVimSurroundTarget({ type: 'line' })).toBe('s')
  })
})

describe('VISUAL_SURROUND_KEYS', () => {
  it('keeps only the keys no other Visual binding claims', () => {
    expect([...VISUAL_SURROUND_KEYS].sort()).toEqual(["'", '(', ')', '`'])
    for (const key of ['"', '[', ']', '{', '}', '<', '>', 'b', 'B', 'S']) {
      expect(VISUAL_SURROUND_KEYS.has(key), key).toBe(false)
    }
  })
})
