/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Universe Editor Authors. All rights reserved.
 *
 *  Surround delimiters for `ys` / `cs` / `ds` and the Visual `S`. Every key is
 *  normalized to a canonical delimiter, so `)` and `b` both mean `(`. Monaco-free,
 *  so the reducer, the editor and the key help share one table.
 *--------------------------------------------------------------------------------------------*/

import type { VimSurroundDelimiter, VimSurroundTarget } from './vimTypes.js'

export interface VimSurroundPair {
  readonly open: string
  readonly close: string
}

export interface VimSurroundResolution extends VimSurroundPair {
  readonly delimiter: VimSurroundDelimiter
}

const BRACKETS: readonly (readonly [VimSurroundDelimiter, readonly string[], string, string])[] = [
  ['(', ['(', ')', 'b'], '(', ')'],
  ['[', ['[', ']'], '[', ']'],
  ['{', ['{', '}', 'B'], '{', '}'],
  ['<', ['<', '>'], '<', '>'],
]

const QUOTES: readonly VimSurroundDelimiter[] = ['"', "'", '`']

const BY_KEY = new Map<string, VimSurroundResolution>()
for (const [delimiter, keys, open, close] of BRACKETS) {
  for (const key of keys) BY_KEY.set(key, { delimiter, open, close })
}
for (const quote of QUOTES) BY_KEY.set(quote, { delimiter: quote, open: quote, close: quote })

/** The pair a typed key asks for; `undefined` when it is not a delimiter. */
export function findVimSurroundDelimiter(key: string): VimSurroundResolution | undefined {
  return BY_KEY.get(key)
}

export function isVimSurroundDelimiter(key: string): key is VimSurroundDelimiter {
  return BY_KEY.has(key)
}

export function surroundPairFor(delimiter: VimSurroundDelimiter): VimSurroundPair {
  const pair = BY_KEY.get(delimiter)
  if (pair === undefined) throw new Error(`[vim] unknown surround delimiter "${delimiter}"`)
  return { open: pair.open, close: pair.close }
}

export function isQuoteDelimiter(delimiter: VimSurroundDelimiter): boolean {
  return QUOTES.includes(delimiter)
}

/** The keys typed so far for a Normal `ys`, as Vim shows them. */
export function formatVimSurroundTarget(target: VimSurroundTarget): string {
  switch (target.type) {
    case 'motion':
      return `${target.motion}${target.char ?? ''}`
    case 'textobject':
      return `${target.around ? 'a' : 'i'}${target.object}`
    case 'line':
      return 's'
  }
}

/** Visual keys with no other binding: they wrap the selection on the spot. */
export const VISUAL_SURROUND_KEYS: ReadonlySet<string> = new Set(['(', ')', "'", '`'])
