import js from '@eslint/js';
import ts from 'typescript-eslint';

export default [
  { ignores: ['node_modules/**', 'react-bits/**', 'test/**'] },
  js.configs.recommended,
  ...ts.configs.recommended
];
