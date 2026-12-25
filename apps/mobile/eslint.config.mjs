// One rule on purpose: a hook after an early return crashes the screen in players' hands, and the
// type check cannot see it. noInlineConfig: the rule cannot be switched off with a comment.
import parser from '@typescript-eslint/parser';
import hooks from 'eslint-plugin-react-hooks';

export default [{
 files:['src/**/*.ts','src/**/*.tsx','App.tsx'],
 linterOptions:{noInlineConfig:true,reportUnusedDisableDirectives:false},
 languageOptions:{parser,parserOptions:{ecmaFeatures:{jsx:true}}},
 plugins:{'react-hooks':hooks},
 rules:{'react-hooks/rules-of-hooks':'error'},
}];
