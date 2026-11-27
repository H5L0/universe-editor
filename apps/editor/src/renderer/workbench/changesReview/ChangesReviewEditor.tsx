/*---------------------------------------------------------------------------------------------
 *  ChangesReviewEditor — the multi-file review tab. Renders a session's changes
 *  or one SCM group's changes as a continuous GitHub-PR-style file list; each
 *  file section folds unchanged regions by default. Data comes from
 *  useSessionReviewFiles / useScmReviewFiles and refreshes with the underlying
 *  source.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  ICommandService,
  IEditorService,
  IInstantiationService,
  localize,
  type IEditorInput,
} from '@universe-editor/platform'
import { useService } from '../useService.js'
import { EditorGroupContext } from '../editor/EditorGroupContext.js'
import {
  ChangesReviewEditorInput,
  type ChangesReviewTarget,
} from '../../services/editor/ChangesReviewEditorInput.js'
import { ChangesReviewFocusRegistry } from '../../services/editor/ChangesReviewFocusRegistry.js'
import { DiffEditorInput } from '../../services/editor/DiffEditorInput.js'
import { scmRowCommandArgs } from '../../services/scm/scmRowCommands.js'
import { ChangesReviewHeader } from './ChangesReviewHeader.js'
import { ReviewFileBlock } from './ReviewFileBlock.js'
import {
  useScmReviewFiles,
  useSessionReviewFiles,
  type ChangesReviewState,
} from './useChangesReviewFiles.js'
import type { ReviewFile, ReviewStats } from './reviewTypes.js'
import styles from './ChangesReview.module.css'

export function ChangesReviewEditor({ input }: { input: IEditorInput }) {
  const reviewInput = input instanceof ChangesReviewEditorInput ? input : undefined
  if (!reviewInput) {
    return (
      <div className={styles['view']} data-testid="changes-review">
        <div className={styles['empty']}>
          {localize('changesReview.unavailableTarget', 'This review is no longer available.')}
        </div>
      </div>
    )
  }
  return reviewInput.target.kind === 'session' ? (
    <SessionReviewBody input={reviewInput} sessionId={reviewInput.target.sessionId} />
  ) : (
    <ScmReviewBody input={reviewInput} target={reviewInput.target} />
  )
}

function SessionReviewBody({
  input,
  sessionId,
}: {
  readonly input: ChangesReviewEditorInput
  readonly sessionId: string
}) {
  const state = useSessionReviewFiles(sessionId)
  return (
    <ChangesReviewView
      input={input}
      title={localize('changesReview.title.session', 'Session Changes')}
      subtitle={sessionId}
      state={state}
      canRefresh={false}
      unavailableMessage={localize(
        'changesReview.sessionUnavailable',
        'This session is no longer available.',
      )}
      emptyMessage={localize(
        'changesReview.empty.session',
        'This session has not modified any files.',
      )}
    />
  )
}

function ScmReviewBody({
  input,
  target,
}: {
  readonly input: ChangesReviewEditorInput
  readonly target: Extract<ChangesReviewTarget, { kind: 'scm' }>
}) {
  const state = useScmReviewFiles(target)
  return (
    <ChangesReviewView
      input={input}
      title={localize('changesReview.title.scm', 'Changes')}
      subtitle={`${target.providerId} · ${target.groupId}`}
      state={state}
      canRefresh
      unavailableMessage={localize(
        'changesReview.providerUnavailable',
        'Source control changes are currently unavailable.',
      )}
      emptyMessage={localize('changesReview.empty.scm', 'There are no changes to review.')}
    />
  )
}

interface ChangesReviewViewProps {
  readonly input: ChangesReviewEditorInput
  readonly title: string
  readonly subtitle: string
  readonly state: ChangesReviewState
  readonly canRefresh: boolean
  readonly unavailableMessage: string
  readonly emptyMessage: string
}

function ChangesReviewView({
  input,
  title,
  subtitle,
  state,
  canRefresh,
  unavailableMessage,
  emptyMessage,
}: ChangesReviewViewProps) {
  const inst = useService(IInstantiationService)
  const editorService = useService(IEditorService)
  const commands = useService(ICommandService)
  const group = useContext(EditorGroupContext)
  const rootRef = useRef<HTMLDivElement>(null)

  const [expandAll, setExpandAll] = useState(false)
  const [resetToken, setResetToken] = useState(0)

  useEffect(() => {
    const element = rootRef.current
    if (!element) return
    const registration = ChangesReviewFocusRegistry.register(input.id, () => element.focus(), {
      groupId: group?.id,
      ownerDocument: element.ownerDocument,
    })
    return () => registration.dispose()
  }, [input.id, group?.id])

  const stats = useMemo<ReviewStats>(() => {
    let additions = 0
    let deletions = 0
    for (const file of state.files) {
      if (file.diff) {
        additions += file.diff.stats.additions
        deletions += file.diff.stats.deletions
      }
    }
    return { additions, deletions }
  }, [state.files])

  const pendingCount = state.files.filter(
    (file) => file.state === 'ready' && file.diff === undefined,
  ).length

  const failedCount = state.files.filter(
    (file) => file.state === 'error' || file.state === 'unavailable',
  ).length

  const message =
    state.error ??
    (failedCount > 0
      ? localize('changesReview.partialError', '{count} files could not be fully loaded.', {
          count: failedCount,
        })
      : null)

  const onToggleExpandAll = useCallback(() => {
    setExpandAll((previous) => {
      if (previous) setResetToken((token) => token + 1)
      return !previous
    })
  }, [])

  const openDiff = useCallback(
    (file: ReviewFile) => {
      if (file.target.kind === 'session') {
        const change = file.target.change
        const diffInput = inst.createInstance(
          DiffEditorInput,
          change.uri,
          change.baseline,
          change.current,
          undefined,
          change.uri,
          true,
        )
        diffInput.setTracksSessionChanges(true)
        void editorService.openEditor(diffInput, { pinned: true })
        return
      }
      const command = file.target.resource.command
      if (!command) return
      void commands.executeCommand(command.command, ...scmRowCommandArgs(file.target.resource))
    },
    [commands, editorService, inst],
  )

  const showEmpty = state.unavailable || (!state.refreshing && state.files.length === 0)

  return (
    <div className={styles['view']} tabIndex={-1} ref={rootRef} data-testid="changes-review">
      <ChangesReviewHeader
        title={title}
        subtitle={subtitle}
        fileCount={state.files.length}
        stats={stats}
        pendingCount={pendingCount}
        expandAll={expandAll}
        onToggleExpandAll={onToggleExpandAll}
        refreshing={state.refreshing}
        onRefresh={canRefresh ? state.refresh : undefined}
        message={message}
      />
      <div className={styles['body']}>
        {showEmpty ? (
          <div className={styles['empty']} data-testid="changes-review-empty">
            {state.unavailable ? unavailableMessage : emptyMessage}
          </div>
        ) : (
          state.files.map((file) => (
            <ReviewFileBlock
              key={file.key}
              file={file}
              expandedAll={expandAll}
              resetToken={resetToken}
              onOpenDiff={openDiff}
            />
          ))
        )}
      </div>
    </div>
  )
}
