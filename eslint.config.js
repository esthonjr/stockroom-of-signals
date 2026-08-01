import js from '@eslint/js';

export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  {
    files: ['**/*.{js,jsx}'],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: {
        window: 'readonly', document: 'readonly', localStorage: 'readonly',
        URL: 'readonly', Blob: 'readonly', HTMLElement: 'readonly', Intl: 'readonly',
        console: 'readonly', navigator: 'readonly', setTimeout: 'readonly',
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': ['error', { varsIgnorePattern: '^(React|[A-Z])', argsIgnorePattern: '^_' }],
    },
  },
];
