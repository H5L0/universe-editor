import { describe, expect, it } from 'vitest'
import { ChangesReviewEditorInput } from '../ChangesReviewEditorInput.js'

describe('ChangesReviewEditorInput', () => {
  it('gives each review target its own stable id', () => {
    const session = new ChangesReviewEditorInput({ kind: 'session', sessionId: 's-1' })
    const scm = new ChangesReviewEditorInput({
      kind: 'scm',
      providerId: 'git',
      rootUri: 'X:/repo',
      groupId: 'workingTree',
    })
    const otherGroup = new ChangesReviewEditorInput({
      kind: 'scm',
      providerId: 'git',
      rootUri: 'X:/repo',
      groupId: 'index',
    })

    expect(session.id).toBe('changesReview:session:s-1')
    expect(session.id).toBe(new ChangesReviewEditorInput({ kind: 'session', sessionId: 's-1' }).id)
    expect(scm.id).not.toBe(otherGroup.id)
    expect(scm.resource.scheme).toBe('universe')
  })

  it('round-trips session and scm targets through serialization', () => {
    const session = new ChangesReviewEditorInput({ kind: 'session', sessionId: 's-2' })
    expect(ChangesReviewEditorInput.deserialize(session.serialize())?.id).toBe(session.id)

    const scm = new ChangesReviewEditorInput({
      kind: 'scm',
      providerId: 'git',
      rootUri: undefined,
      groupId: 'workingTree',
    })
    expect(ChangesReviewEditorInput.deserialize(scm.serialize())?.id).toBe(scm.id)
  })

  it('rejects malformed serialized data', () => {
    expect(ChangesReviewEditorInput.deserialize(null)).toBeNull()
    expect(ChangesReviewEditorInput.deserialize({})).toBeNull()
    expect(ChangesReviewEditorInput.deserialize({ schema: 2, target: {} })).toBeNull()
    expect(
      ChangesReviewEditorInput.deserialize({
        schema: 1,
        target: { kind: 'session', sessionId: '' },
      }),
    ).toBeNull()
    expect(
      ChangesReviewEditorInput.deserialize({ schema: 1, target: { kind: 'other' } }),
    ).toBeNull()
  })
})
