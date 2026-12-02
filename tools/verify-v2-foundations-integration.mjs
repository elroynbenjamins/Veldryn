import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join,relative} from 'node:path';

const root=process.cwd();
const read=path=>readFileSync(join(root,path),'utf8');
const requireMatch=(path,re,label)=>{
 const value=read(path);
 if(!re.test(value))throw Error(`v2_integration_guard:${label}:${path}`);
};
const forbid=(path,re,label)=>{
 const value=read(path);
 if(re.test(value))throw Error(`v2_integration_guard:${label}:${path}`);
};
const walk=dir=>{
 const full=join(root,dir),out=[];
 for(const name of readdirSync(full)){
  const p=join(full,name),s=statSync(p);
  if(s.isDirectory())out.push(...walk(relative(root,p)));
  else out.push(relative(root,p).replaceAll('\\\\','/'));
 }
 return out;
};

// Hard-false review gates.
requireMatch('apps/mobile/src/core/exploration-scouting-cutover-ui-review.ts',
 /SCOUTING_2_UI_CUTOVER_RELEASED=false as const/,'scouting_cutover_open');
requireMatch('apps/mobile/src/core/exploration-scouting-online-review.ts',
 /SCOUTING_ONLINE_VIEW_RELEASED=false as const/,'scouting_online_open');
requireMatch('apps/mobile/src/content/skills-v2-preview.ts',
 /SKILLS_V2_PUBLIC_ENABLED=false as const/,'skills_public_open');
requireMatch('apps/mobile/src/core/activity-loadout-editor-review.ts',
 /ACTIVITY_LOADOUT_EDITOR_LIVE=false as const/,'loadout_editor_live');
requireMatch('apps/mobile/src/core/gathering-speed-v2-review.ts',
 /GATHERING_SPEED_V2_LIVE=false as const/,'gathering_speed_live');
requireMatch('apps/mobile/src/core/tutorial-snapshot-review.ts',
 /mayMountLive:false as const/,'tutorial_live_mount');
requireMatch('backend/online/story-journal-atomic-review.ts',
 /JOURNAL_ATOMIC_REVIEW_RELEASED=false/,'story_writer_released');
requireMatch('backend/online/story-journal-atomic-review.ts',
 /journal_atomic_writer_not_released/,'story_writer_missing_fail_closed');
requireMatch('apps/mobile/src/components/EquipmentCraftingV2CataloguePreview.tsx',
 /no crafting enabled/i,'equipment_preview_authoritative');
requireMatch('backend/src/server/combat/v2/action-stream-rng-review.ts',
 /live 1\.x deterministic-rng\.ts remains\s*\*?\s*unchanged/i,'rng_review_boundary_missing');

// Gated Scouting hooks must remain gated on both live surfaces.
requireMatch('apps/mobile/src/screens/SkillsScreen.tsx',
 /initialSkill==='exploration'&&SCOUTING_2_UI_CUTOVER_RELEASED/,'scouting_skills_ungated');
requireMatch('apps/mobile/src/components/CombatCompanionPanel.tsx',
 /!SCOUTING_2_UI_CUTOVER_RELEASED&&section==='Expeditions'/,'scouting_companion_ungated');

// Live runtime must not directly import hidden foundations.
forbid('backend/src/server/combat/engine.ts',
 /action-stream-rng-review|engine-v2-review|enemy-engine-authority|equipment-trait-engine-authority/,
 'live_combat_imports_v2');
forbid('backend/src/server/combat/deterministic-rng.ts',
 /ActionStreamRngReview|COMBAT_V2_RNG_RELEASE_CANDIDATE|fullRangeReview/,
 'live_rng_contains_v2');
forbid('backend/supabase/functions/gameplay/index.ts',
 /story-journal|exploration-scouting|progression\/v2|action-stream-rng-review/,
 'gameplay_edge_imports_v2');
forbid('backend/supabase/functions/coop/index.ts',
 /story-journal|exploration-scouting|progression\/v2|action-stream-rng-review/,
 'coop_edge_imports_v2');
forbid('apps/mobile/src/core/release-flags.ts',
 /SKILLS_V2_PUBLIC_ENABLED|SCOUTING_2_UI_CUTOVER_RELEASED|ACTIVITY_LOADOUT_EDITOR_LIVE/,
 'release_flags_own_review_switches');

// Review-only presentation components must not be imported by live screens.
// Scouting is the one approved exception and is separately hard-gated above.
const livePresentation=walk('apps/mobile/src/screens')
 .concat(['apps/mobile/App.tsx'])
 .filter(path=>/\.(ts|tsx)$/.test(path));
const forbiddenPresentation=[
 'PassiveTreeV2Modal',
 'EquipmentCraftingV2CataloguePreview',
 'BossV2CounterplayPreview',
 'StoryJournal2Review',
 'StoryJournalRecords2Review',
 'StoryQuestDetail2Review',
 'StoryQuestTracker2Review',
 'ActivityLoadoutPreview',
 'GatheringBonusReviewPanel',
 'ReturningTourReviewPopup',
];
for(const path of livePresentation){
 const value=read(path);
 for(const symbol of forbiddenPresentation)
  if(value.includes(symbol))throw Error(`v2_integration_guard:live_presentation_import:${path}:${symbol}`);
}

console.log(JSON.stringify({
 kind:'VELDRYN_V2_FOUNDATIONS_INTEGRATION_GUARD',
 hiddenGates:8,
 scoutingLiveHooks:2,
 protectedLiveSources:5,
 forbiddenPresentationComponents:forbiddenPresentation.length,
 result:'pass',
}));
