'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const popup=read('src/components/RewardPopup.tsx');
const timeline=read('src/components/ActivityQueueResults.tsx');
const summary=read('src/components/WelcomeBackSummary.tsx');
const icons=read('src/core/activity-icon.ts');
const recipes=read('src/content/cross-profession-components.ts');

// Compact presentation is strictly opt-in for narrow offline reports. The
// standard reward popup (including the Galaxy S24+ layout) stays unchanged.
assert(popup.includes('compactOffline=shouldUseCompactOfflineReport(welcomeBack,width)'));
assert(popup.includes("import {shouldUseCompactOfflineReport} from '../core/offline-report-layout'"));
assert(popup.includes('compactOffline&&s.compactCard'));
assert(popup.includes('compactOffline&&s.compactCardContent'));
assert(popup.includes('compactOffline&&s.compactActionArea'));
assert(popup.includes("compactCard:{maxHeight:'96%'"));
// Welcome-back reports render the dedicated summary; narrow screens get its compact variant.
assert(popup.includes('<WelcomeBackSummary collected={!welcomeBack} ')&&popup.includes('compact={compactOffline}'));
assert(summary.includes('const columns=compact?5:6'));
assert(summary.includes('compact&&s.statValueCompact'));
assert(summary.includes('compact&&s.highlightArtCompact'));
assert(summary.includes('numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}'));
// Long loot lists collapse behind one labelled tile instead of a details toggle.
assert(summary.includes('overflow=tiles.length>columns*2&&!showAllLoot'));
assert(summary.includes("accessibilityLabel={hiddenCount>0?gt('Show {count} more',{count:hiddenCount}):gt(\"Show less\")}"));

// Both reports resolve recipe IDs and wrap mastery values.
assert(popup.includes("activity?activityTargetLabel(activity):'Activity'"));
assert(summary.includes('gl(rewardSourceLabel(row.actionId))'));
assert(!summary.includes("row.actionId.replace(/_/g,' ')")&&!popup.includes("row.actionId.replace(/_/g,' ')"));
assert(summary.includes("gt('R{rank} · {percent}% to R{next}'"));
assert(summary.includes('gl(activityTargetLabel(row.activity))'));

// Compact timeline keeps the normal presentation as its fallback and
// retains access to each activity's loot and queue warnings.
assert(timeline.includes("compact=false}:{reward:RewardBundle;numberMode:'abbreviated'|'exact';compact?:boolean}"));
assert(timeline.includes('if(compact)return <View'));
assert(timeline.includes('<MonsterPortraitFrame monster={monster} size={40} framed={false}/>'));
assert(timeline.includes('<MonsterPortraitFrame monster={monster} size={28} framed={false}/>'));
assert(timeline.includes('reward.pendingQueue?.map'));
assert(timeline.includes('recipeDef(row.activity.targetId)')&&timeline.includes('recipe?.name')&&timeline.includes('localizedRecipeName(language,recipe)'),'Resolve actual recipe names, retaining English fallback and German localization');
assert(timeline.includes('compactStatus'));
assert(timeline.includes('!currentShownInTimeline||current.queueGoalsCompleted'));
assert(timeline.includes("numberOfLines={language==='de'?undefined:2}"));
assert(timeline.includes('numberOfLines={1} adjustsFontSizeToFit'));
assert(timeline.includes('reward.offlineCapReached'));

// In particular, processing cloth bindings must not use the cooking icon.
assert(icons.includes('recipeSkillById.get(targetId)'));
assert(recipes.includes("id:'WEAVE_CLOTH_BINDINGS',name:'Weave Cloth Bindings',skillId:'tailoring'"));

console.log('PASS: compact offline report is narrow-only, accessible, resilient to overflow, and keeps tailoring art');
