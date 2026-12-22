import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { fixupConfigRules } from '@eslint/compat';
import { FlatCompat } from '@eslint/eslintrc';
import js from '@eslint/js';
import tsParser from '@typescript-eslint/parser';
import reactRefresh from 'eslint-plugin-react-refresh';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import globals from 'globals';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

export default [
  {
    ignores: [
      '**/dist/**',
      'dist-*/**',
      '.dev-peers/**',
      '**/.eslintrc.cjs',
      'e2e-results/**',
      'storybook-static/**',
      'automerge-repo-data/**',
      '.claude/worktrees/**',
    ],
  },
  ...fixupConfigRules(
    compat.extends(
      'eslint:recommended',
      'plugin:@typescript-eslint/recommended',
      'plugin:react-hooks/recommended',
      'prettier',
      'plugin:prettier/recommended',
      'plugin:storybook/recommended'
    )
  ),
  {
    plugins: {
      'react-refresh': reactRefresh,
      'simple-import-sort': simpleImportSort,
    },

    languageOptions: {
      globals: {
        ...globals.browser,
      },

      parser: tsParser,
    },

    rules: {
      'react-refresh/only-export-components': [
        'warn',
        {
          allowConstantExport: true,
        },
      ],

      'sort-imports': 'off',
      'simple-import-sort/imports': 'error',
    },
  },
  {
    // Shared by integration and E2E tests; no other module may import it.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/**/integration-tests/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/git-testing', '**/git-testing/*'],
              message: 'The Git testing module is for tests only.',
            },
          ],
        },
      ],
    },
  },
  {
    // Integration tests.
    files: ['src/**/integration-tests/**'],
    rules: {
      'react-hooks/rules-of-hooks': 'off',
      // Fixtures with no dependencies take an empty `{}` on purpose.
      'no-empty-pattern': 'off',
    },
  },
  {
    // E2E tests.
    files: ['e2e/**/*.ts'],
    rules: {
      'react-hooks/rules-of-hooks': 'off',
      // Fixtures with no dependencies take an empty `{}` on purpose.
      'no-empty-pattern': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
];
