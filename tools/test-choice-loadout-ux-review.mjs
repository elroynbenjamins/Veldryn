import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const editor=read('apps/mobile/src/components/ChoiceLoadoutExtrasV2.tsx'),host=read('apps/mobile/src/components/ChoiceLoadoutV2Preview.tsx'),tree=read('apps/mobile/src/components/PassiveTreeV2Modal.tsx'),theme=read('apps/mobile/src/theme/theme.ts');
assert.match(editor,/presentationStyle="fullScreen" allowSwipeDismissal=\{false\}/);
assert.match(editor,/onRequestClose=\{requestClose\}/);
assert.match(editor,/minHeight:touchTargetMin/);
assert.match(editor,/accessibilityRole="radio" accessibilityState=\{\{checked,disabled\}\}/);
assert.match(editor,/accessibilityLabel="Search choices"/);
assert.match(editor,/FlatList/);
assert.doesNotMatch(editor,/nestedScrollEnabled/);
assert.match(editor,/if\(dirty\)setDiscard\(true\)/);
assert.match(editor,/Save these choices, including None/);
assert.match(editor,/blocked=busy\|\|needsRecovery\|\|locked/);
assert.match(editor,/if\(busy\)return;if\(field\)/);
assert.match(host,/locked=\{view.busy\}/);
assert.match(host,/await refresh\(\);setExtrasSlot\(null\)/);
assert.match(host,/fontScale>1\.2/);
assert.match(host,/compact&&s.stack/);
assert.match(host,/accessibilityLiveRegion="polite"/);
assert.match(tree,/mode==='stats'&&!confirmation\?<GameButton compact tone="danger" title="Reset tree"/);
assert.match(tree,/showRoute&&nextStep&&mode!=='stats'/);
assert.match(tree,/optionRow:\{minHeight:44/);
assert.match(tree,/allowSwipeDismissal=\{false\}/);
assert.match(theme,/touchTargetMin=44/);
assert.match(theme,/touchTargetPreferred=48/);
const live=read('apps/mobile/App.tsx');
assert.doesNotMatch(live,/ChoiceLoadoutV2Preview|ChoiceLoadoutExtrasV2|PassiveTreeV2ConnectedPreview/);
if(/loadoutRepository=\{choiceRepository\}/.test(live)){
 // The probe read was removed on purpose: since PR 2593 nothing used its answer, and it
 // sent one extra server read on every visit to Skills. Keep it out.
 assert.doesNotMatch(live,/probeAvailability/);
 // Gating the mount on it had raced hydration and dropped valid accounts onto the
 // local practice tree. The
 // repository's own read/refresh path is the authority, so staging takes
 // precedence and production stands behind it.
 assert.match(live,/const choiceRepository=stagingChoiceRepository\?\?productionChoiceRepository/);
}
console.log('PASS: structural compact UX, picker search, explicit recovery/discard, non-color status, touch targets, progressive route controls and live isolation. Native layout QA still required.');
