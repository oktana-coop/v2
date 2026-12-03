import type { ValueOf } from 'type-fest';

import {
  type CodeBlockLanguage,
  codeBlockLanguageNames,
  codeBlockLanguages,
} from './code-block-languages';

const MARKDOWN = 'markdown';
const HTML = 'html';
const LATEX = 'latex';
const TEX = 'tex';
const TYPST = 'typst';

export const rawBlockFormats = {
  MARKDOWN,
  HTML,
  LATEX,
  TEX,
  TYPST,
} as const;

export type RawBlockFormat = ValueOf<typeof rawBlockFormats>;

export const rawBlockFormatLanguages: Record<
  RawBlockFormat,
  CodeBlockLanguage
> = {
  [MARKDOWN]: codeBlockLanguages.MARKDOWN,
  [HTML]: codeBlockLanguages.HTML,
  [LATEX]: codeBlockLanguages.LATEX,
  [TEX]: codeBlockLanguages.TEX,
  [TYPST]: codeBlockLanguages.TYPST,
};

const isRawBlockFormat = (format: string): format is RawBlockFormat =>
  (Object.values(rawBlockFormats) as string[]).includes(format);

// Formats outside the list show as Pandoc names them.
export const rawBlockFormatName = (format: string): string =>
  isRawBlockFormat(format)
    ? codeBlockLanguageNames[rawBlockFormatLanguages[format]]
    : format;

// Formats outside the list show as plain text.
export const rawBlockFormatLanguage = (format: string): CodeBlockLanguage =>
  isRawBlockFormat(format)
    ? rawBlockFormatLanguages[format]
    : codeBlockLanguages.PLAINTEXT;
