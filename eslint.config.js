import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'node_modules/**/*',
      'aestylia-main/**/*',
      'js/**/*',
      'src/**/*',
      'server.js'
    ]
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
