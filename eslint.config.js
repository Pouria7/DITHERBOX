import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/node_modules/**', '**/*.d.ts'],
  },
  {
    files: ['packages/engine/src/**/*.ts'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: 'module',
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['svelte', 'svelte/*', '**/stores/**', '**/ui/**', 'ditherbox-app', '*apps/ditherbox*'],
              message: 'Engine package must remain framework-agnostic and cannot import Svelte or app modules.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'document', message: 'Engine must not access document directly; inject via EngineAssets.' },
        { name: 'window', message: 'Engine must not access window directly.' },
        { name: 'performance', message: 'Engine must not read performance.now(); pass explicit time to renderFrame().' },
        { name: 'Image', message: 'Engine must not instantiate Image(); inject assets.loadImage().' },
        { name: 'requestAnimationFrame', message: 'Engine is pull-based; manage animation loops in the host app.' },
        { name: 'cancelAnimationFrame', message: 'Engine is pull-based; manage animation loops in the host app.' },
      ],
    },
  }
);
