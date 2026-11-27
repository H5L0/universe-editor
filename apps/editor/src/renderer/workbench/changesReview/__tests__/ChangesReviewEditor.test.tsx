import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import {
  ICommandService,
  IEditorService,
  IFileService,
  IUriIdentityService,
  InstantiationService,
  ServiceCollection,
  URI,
  UriIdentityService,
  observableValue,
  type ICommandService as ICommandServiceType,
  type IEditorService as IEditorServiceType,
  type IOpenEditorServiceOptions,
  type IFileService as IFileServiceType,
  type IEditorInput,
} from '@universe-editor/platform'
import { ChangesReviewEditorInput } from '../../../services/editor/ChangesReviewEditorInput.js'
import {
  ISessionChangeTrackerService,
  type SessionFileChange,
} from '../../../services/acp/session/sessionChangeTracker.js'
import { ServicesContext } from '../../useService.js'
import { ChangesReviewEditor } from '../ChangesReviewEditor.js'

vi.mock('../../editor/monaco/MonacoLoader.js', () => ({
  MonacoLoader: {
    ensureInitialized: () =>
      Promise.resolve({
        editor: {
          // Matches monaco's colorizer: one <br/> after every line, including the last.
          colorize: (code: string) =>
            Promise.resolve(
              `${code
                .split('\n')
                .map(
                  (line) =>
                    `<span class="mtk1">${line.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'))}</span>`,
                )
                .join('<br/>')}<br/>`,
            ),
        },
      }),
  },
}))

vi.mock('../../editor/monaco/languageId.js', () => ({
  resolveLanguageId: () => 'typescript',
}))

function change(path: string, baseline: string, current: string): SessionFileChange {
  return {
    uri: URI.file(path),
    path,
    baseline,
    current,
    status: 'modified',
    origin: 'agent',
    baselineSource: 'reported',
    hasTexts: true,
    batchCount: 1,
  }
}

function setup(changes: readonly SessionFileChange[]) {
  const opened: Array<{ input: IEditorInput; options: IOpenEditorServiceOptions | undefined }> = []
  const changesObs = observableValue<readonly SessionFileChange[]>('test.changes', changes)
  const services = new ServiceCollection()
  services.set(IEditorService, {
    _serviceBrand: undefined,
    openEditor(input: IEditorInput, options?: IOpenEditorServiceOptions) {
      opened.push({ input, options })
      return Promise.resolve(undefined)
    },
  } as unknown as IEditorServiceType)
  services.set(IFileService, { _serviceBrand: undefined } as unknown as IFileServiceType)
  services.set(ICommandService, { _serviceBrand: undefined } as unknown as ICommandServiceType)
  services.set(IUriIdentityService, new UriIdentityService('linux'))
  services.set(ISessionChangeTrackerService, {
    _serviceBrand: undefined,
    changesFor: () => changesObs,
  } as unknown as ISessionChangeTrackerService)
  const inst = new InstantiationService(services)
  const input = new ChangesReviewEditorInput({ kind: 'session', sessionId: 's1' })
  const result = render(
    <ServicesContext.Provider value={inst}>
      <ChangesReviewEditor input={input} />
    </ServicesContext.Provider>,
  )
  return { ...result, opened, changesObs }
}

afterEach(() => cleanup())

describe('ChangesReviewEditor — session', () => {
  it('renders one block per changed file with +/- stats', async () => {
    const { container } = setup([
      change('X:/ws/a.ts', 'one\ntwo\nthree\nfour\nfive\n', 'one\ntwo\nTHREE\nfour\nfive\n'),
    ])

    expect(await screen.findByText('a.ts')).toBeTruthy()
    await waitFor(() => expect(screen.getAllByText('+1').length).toBeGreaterThan(0))
    expect(screen.getAllByTestId('changes-review-file')).toHaveLength(1)
    // Colorized lines carry Monaco's token class.
    await waitFor(() => expect(container.querySelector('.mtk1')).toBeTruthy())
    expect(container.innerHTML).toContain('mtk1')
  })

  it('folds unchanged regions and expands a gap on click', async () => {
    const lines = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`)
    const edited = [...lines]
    edited[14] = 'changed'
    setup([change('X:/ws/a.ts', `${lines.join('\n')}\n`, `${edited.join('\n')}\n`)])

    const gap = (await screen.findAllByTestId('changes-review-gap'))[0]
    expect(gap).toBeTruthy()
    expect(screen.queryByText('line 1')).toBeNull()
    fireEvent.click(gap as HTMLElement)
    await waitFor(() => expect(screen.getByText('line 1')).toBeTruthy())
  })

  it('opens the single-file diff from a file header', async () => {
    const { opened } = setup([change('X:/ws/a.ts', 'old\n', 'new\n')])
    const button = await screen.findByTestId('changes-review-open-diff')
    fireEvent.click(button)
    await waitFor(() => expect(opened).toHaveLength(1))
    expect(opened[0]?.input.type).toBe('diff')
  })

  it('shows the empty state when the session has no changes', async () => {
    setup([])
    expect(await screen.findByTestId('changes-review-empty')).toBeTruthy()
  })
})
