import * as Effect from 'effect/Effect';
import { type Node } from 'prosemirror-model';
import {
  AddMarkStep,
  AttrStep,
  DocAttrStep,
  RemoveMarkStep,
  ReplaceStep,
} from 'prosemirror-transform';
import { describe, expect, it, vi } from 'vitest';

import {
  cliTypes,
  type Wasm,
} from '../../../../../modules/infrastructure/wasm';
import {
  PatchErrorTag,
  RichTextLibErrorTag,
  UnrepresentableContentErrorTag,
  VersionedDocumentDiffErrorTag,
} from '../../errors';
import {
  CURRENT_SCHEMA_VERSION,
  type RichTextDocument,
  richTextRepresentations,
} from '../../models';
import { pmDocToJSONString } from '../../prosemirror';
import { type PMStep } from '../../prosemirror/hs-lib';
import { schema } from '../../prosemirror/schema';
import { doc, heading, para } from '../../prosemirror/test-utils';
import { markdownDocument } from '../../test-utils';
import { createAdapter } from './index';

const proseMirrorDocument = (pmDoc: Node): RichTextDocument => ({
  schemaVersion: CURRENT_SCHEMA_VERSION,
  representation: richTextRepresentations.PROSEMIRROR,
  content: pmDocToJSONString(pmDoc),
});

const pmDocBefore = doc([heading({ text: 'Title' }), para('Hello world')]);

const afterJSON = doc([
  heading({ text: 'Title', level: 2 }),
  para('Hello big world'),
]).toJSON();

const steps = ({
  mockedCliRun,
  docAfter = markdownDocument('## Title\n\nHello big world'),
}: {
  mockedCliRun: Wasm['runWasiCLIOutputingText'];
  docAfter?: RichTextDocument;
}) =>
  Effect.runPromise(
    createAdapter({ runWasiCLIOutputingText: mockedCliRun }).proseMirrorSteps({
      pmDocBefore,
      docAfter,
      proseMirrorSchema: schema,
    })
  );

const failure = ({
  mockedCliRun,
}: {
  mockedCliRun: Wasm['runWasiCLIOutputingText'];
}) =>
  Effect.runPromise(
    createAdapter({ runWasiCLIOutputingText: mockedCliRun })
      .proseMirrorSteps({
        pmDocBefore,
        docAfter: markdownDocument('x'),
        proseMirrorSchema: schema,
      })
      .pipe(Effect.flip)
  );

const frontMatter = 'status: draft\n';

const success = (stepsJSON: PMStep[]) =>
  JSON.stringify({ data: { doc: afterJSON, steps: stepsJSON } });

const diffOutput = ({ metadataDiff }: { metadataDiff: unknown }) =>
  JSON.stringify({ data: { doc: afterJSON, decorations: [], metadataDiff } });

const diff = ({ output }: { output: string }) =>
  createAdapter({
    runWasiCLIOutputingText: vi
      .fn<Wasm['runWasiCLIOutputingText']>()
      .mockResolvedValue(output),
  }).proseMirrorDiff({
    representation: richTextRepresentations.MARKDOWN,
    proseMirrorSchema: schema,
    docBefore: '---\ndraft: true\n---\n',
    docAfter: '---\ndraft: false\n---\n',
    transformImageSrc: (src) => src,
  });

describe('pandoc-diff-patch proseMirrorDiff', () => {
  it('fails with DiffError, with the messages of all the CLI errors', async () => {
    const mockedCliRun = vi.fn().mockResolvedValue(
      JSON.stringify({
        errors: [
          { type: 'readError', message: 'Invalid block type' },
          { type: 'readError', message: 'Unexpected end-of-input' },
        ],
      })
    );

    const result = createAdapter({
      runWasiCLIOutputingText: mockedCliRun,
    }).proseMirrorDiff({
      representation: richTextRepresentations.MARKDOWN,
      proseMirrorSchema: schema,
      docBefore: 'Hello',
      docAfter: 'Hello world',
      transformImageSrc: (src) => src,
    });

    await expect(result).rejects.toMatchObject({
      _tag: VersionedDocumentDiffErrorTag,
      message: 'Diff failed: Invalid block type, Unexpected end-of-input',
    });
  });

  it('fails with UnrepresentableContentError for content the editor cannot show', async () => {
    const mockedCliRun = vi.fn().mockResolvedValue(
      JSON.stringify({
        errors: [
          {
            type: 'unrepresentableContentError',
            message:
              "The document has content ProseMirror can't represent: rawBlockNotes",
            content: ['rawBlockNotes'],
          },
        ],
      })
    );

    const result = createAdapter({
      runWasiCLIOutputingText: mockedCliRun,
    }).proseMirrorDiff({
      representation: richTextRepresentations.MARKDOWN,
      proseMirrorSchema: schema,
      docBefore: 'Hello',
      docAfter: '| a | b[^1] |\n|---|---|\n| 1 | 2 |\n\n[^1]: A note.\n',
      transformImageSrc: (src) => src,
    });

    await expect(result).rejects.toMatchObject({
      _tag: UnrepresentableContentErrorTag,
      data: { content: ['rawBlockNotes'] },
    });
  });

  it('returns the metadata diff', async () => {
    const metadataDiff = [
      {
        op: 'copy',
        key: 'tags',
        values: [
          {
            op: 'copy',
            type: 'MetaList',
            items: [
              { op: 'delete', type: 'MetaInlines', hasChanges: true },
              { op: 'copy', type: 'MetaInlines', hasChanges: false },
              { op: 'insert', type: 'MetaInlines', hasChanges: true },
            ],
          },
        ],
      },
      {
        op: 'copy',
        key: 'draft',
        values: [{ type: 'MetaBoolDiff', before: true, after: false }],
      },
    ];

    const result = await diff({ output: diffOutput({ metadataDiff }) });

    expect(result.metadataDiff).toEqual(metadataDiff);
  });

  it('returns no metadata diff when the CLI sends none', async () => {
    const result = await diff({ output: diffOutput({ metadataDiff: null }) });

    expect(result.metadataDiff).toBeNull();
  });

  it('fails with DiffError for a metadata diff of an unexpected shape', async () => {
    const result = diff({
      output: diffOutput({
        metadataDiff: [{ op: 'move', key: 'title', values: [] }],
      }),
    });

    await expect(result).rejects.toMatchObject({
      _tag: VersionedDocumentDiffErrorTag,
    });
  });
});

describe('pandoc-diff-patch proseMirrorSteps', () => {
  it('invokes the CLI with the live doc as ProseMirror and a markdown after side', async () => {
    const mockedCliRun = vi.fn().mockResolvedValue(success([]));

    await steps({ mockedCliRun });

    expect(mockedCliRun).toHaveBeenCalledWith({
      type: cliTypes.HS_LIB,
      args: [
        'v2-hs-lib',
        'proseMirrorSteps',
        '--before-format',
        'prosemirror',
        '--after-format',
        'markdown',
        '--',
        pmDocToJSONString(pmDocBefore),
        '## Title\n\nHello big world',
      ],
    });
  });

  it('passes a ProseMirror after side through in its own format', async () => {
    const mockedCliRun = vi.fn().mockResolvedValue(success([]));
    const docAfter = proseMirrorDocument(doc([para('Hello big world')]));

    await steps({ mockedCliRun, docAfter });

    expect(mockedCliRun).toHaveBeenCalledWith({
      type: cliTypes.HS_LIB,
      args: [
        'v2-hs-lib',
        'proseMirrorSteps',
        '--before-format',
        'prosemirror',
        '--after-format',
        'prosemirror',
        '--',
        pmDocToJSONString(pmDocBefore),
        docAfter.content,
      ],
    });
  });

  it('returns the after doc and the steps as prosemirror-transform steps', async () => {
    const mockedCliRun = vi.fn().mockResolvedValue(
      success([
        { stepType: 'attr', pos: 0, attr: 'level', value: 2 },
        {
          stepType: 'replace',
          from: 14,
          to: 14,
          slice: { content: [{ type: 'text', text: 'big ' }] },
        },
        { stepType: 'addMark', from: 14, to: 17, mark: { type: 'strong' } },
        { stepType: 'removeMark', from: 14, to: 17, mark: { type: 'em' } },
        { stepType: 'docAttr', attr: 'frontMatter', value: frontMatter },
      ])
    );

    const result = await steps({ mockedCliRun });

    expect(result.pmDocAfter.toJSON()).toEqual(afterJSON);
    expect(result.steps).toHaveLength(5);
    expect(result.steps[0]).toBeInstanceOf(AttrStep);
    expect(result.steps[1]).toBeInstanceOf(ReplaceStep);
    expect(result.steps[2]).toBeInstanceOf(AddMarkStep);
    expect(result.steps[3]).toBeInstanceOf(RemoveMarkStep);
    expect(result.steps[4]).toBeInstanceOf(DocAttrStep);
    expect(result.steps.map((step) => step.toJSON())).toEqual([
      { stepType: 'attr', pos: 0, attr: 'level', value: 2 },
      {
        stepType: 'replace',
        from: 14,
        to: 14,
        slice: { content: [{ type: 'text', text: 'big ' }] },
      },
      { stepType: 'addMark', from: 14, to: 17, mark: { type: 'strong' } },
      { stepType: 'removeMark', from: 14, to: 17, mark: { type: 'em' } },
      { stepType: 'docAttr', attr: 'frontMatter', value: frontMatter },
    ]);
  });

  it('fails with PatchError when the CLI reports errors', async () => {
    const mockedCliRun = vi.fn().mockResolvedValue(
      JSON.stringify({
        errors: [{ type: 'patchError', message: 'Cannot emit steps: table' }],
      })
    );

    const error = await failure({ mockedCliRun });

    expect(error._tag).toBe(PatchErrorTag);
    expect(error.message).toContain('Cannot emit steps: table');
  });

  it('fails with RichTextLibError when the CLI output is not JSON', async () => {
    const mockedCliRun = vi.fn().mockResolvedValue('');

    const error = await failure({ mockedCliRun });

    expect(error._tag).toBe(RichTextLibErrorTag);
  });

  it('fails with RichTextLibError when the CLI call rejects', async () => {
    const mockedCliRun = vi.fn().mockRejectedValue(new Error('wasm exploded'));

    const error = await failure({ mockedCliRun });

    expect(error._tag).toBe(RichTextLibErrorTag);
    expect(error.message).toBe('wasm exploded');
  });

  it('fails with RichTextLibError on a malformed step', async () => {
    const mockedCliRun = vi.fn().mockResolvedValue(
      JSON.stringify({
        data: { doc: afterJSON, steps: [{ stepType: 'teleport', from: 1 }] },
      })
    );

    const error = await failure({ mockedCliRun });

    expect(error._tag).toBe(RichTextLibErrorTag);
  });
});
