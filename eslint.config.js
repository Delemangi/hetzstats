import {
  base,
  browser,
  perfectionist,
  prettier,
  react,
  typescript,
} from 'eslint-config-imperium';

const config = [
  {
    ignores: [
      '.cloudflare',
      '.react-router',
      '.wrangler',
      'build',
      'drizzle',
      'playwright-report',
      'test-results',
      'worker-configuration.d.ts',
    ],
  },
  ...base,
  browser,
  react,
  typescript,
  prettier,
  perfectionist,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/max-params': ['error', { max: 5 }],
      // Loaders throw responses to set a status; React Router expects this.
      '@typescript-eslint/only-throw-error': 'off',
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true },
      ],
      // Type imports stay on their own line.
      'no-duplicate-imports': ['error', { allowSeparateTypeImports: true }],
      // TypeScript already reports unknown names, including global types.
      'no-undef': 'off',
      // `exactOptionalPropertyTypes` gives the two different meanings.
      'sonarjs/no-redundant-optional': 'off',
      'sonarjs/no-reference-error': 'off',
      // The default export is a React Router convention, named like this.
      'unicorn/default-export-style': 'off',
      // Not yet available in every browser the site supports.
      'unicorn/prefer-temporal': 'off',
    },
  },
  {
    files: ['app/root.tsx', 'app/routes/**'],
    rules: {
      // The React Router plugin handles refresh for loader and meta exports.
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    files: ['app/entry.server.tsx', 'workers/**'],
    rules: {
      // Workers Logs collects console output.
      'no-console': 'off',
    },
  },
  {
    files: ['workers/sources/**'],
    rules: {
      // Field names come from Hetzner's API.
      camelcase: 'off',
    },
  },
];

export default config;
