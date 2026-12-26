import {QUICK_NAV_DESTINATIONS} from '../src/core/quick-navigation';
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
function ok(value:unknown,message:string):asserts value{if(!value)throw new Error(message);}
const read=(path:string)=>fs.readFileSync(path,'utf8');

const app=read('App.tsx');
const attention=read('src/core/navigation-notifications.ts');
const account=read('src/screens/MoreScreen.tsx');
const inspector=read('src/components/ItemQuickInspect.tsx');
const quickNav=read('src/components/GameTopBar.tsx');
const eventHub=read('src/screens/EventScreen.tsx');
const confirmation=read('src/components/ConfirmModal.tsx');

ok(app.includes('...actionableClaimNotifications({storyRewards:storyClaimCount,challengeRewards:questClaims.challenges,milestoneRewards:questClaims.milestones,overflowStacks:overflowStackCount})'),
 'Only truly claimable story, class challenge, milestone and overflow rewards contribute to badges');
ok(!app.includes('eventReadyClaimCount(state,now)'),
 'Opening Veldryn must not create event reward attention notifications');
ok(app.includes('questRewardCount={questClaims.challenges+questClaims.milestones} journalRewardCount={storyClaimCount}')&&!app.includes('eventRewardCount={eventClaimCount}'),
 'Account hub separates Journal and recurring quest claim attention without event alerts');
ok(attention.includes("story_reward_ready:'AdventurersJournal'")&&attention.includes("class_challenge_reward_ready:'Quests'")&&attention.includes("quest_milestone_reward_ready:'Quests'")&&attention.includes("inventory_overflow:'Inventory'"),
 'Story claims lead to Journal and recurring claims to Quests, with overflow only in Inventory');
ok(account.includes("if(id==='Quests'&&questRewardCount>0)")&&account.includes("if(id==='AdventurersJournal'&&journalRewardCount>0)")&&!account.includes('eventRewardCount'),
 'Account hub highlights earned quest claims without adding event claim badges');
ok(QUICK_NAV_DESTINATIONS.some(id=>id==='Events')&&quickNav.includes('QUICK_NAV_DESTINATIONS.filter(item=>!draft.includes(item))')&&quickNav.includes('[...QUICK_NAV_DESTINATIONS] as QuickNavDestination[]'),
 'Event remains reachable in quick navigation without a claim-notification badge');
const priority=account.match(/const attentionPriority:MoreDestination\[\]\s*=\s*\[([^\]]*)\]/);
ok(priority,'Account attention priority must be explicit');
const priorityIds=[...priority[1].matchAll(/'([^']+)'/g)].map(match=>match[1]);
ok(priorityIds.join('|')==='Activity|NewUnlocks|AdventurersJournal|Quests|DailySupplies|Companions|Party|Friends|Guild',
 'A genuine ready character slot leads the Account attention rail; all other established priority and the exclusion of Events stay unchanged');
ok(!priorityIds.includes('Events')&&account.includes("attentionDestinations=attentionPriority.filter(id=>visibleDestination(id)&&!!attentionLabel(id))")&&account.includes("attentionDestinations.includes('Activity')"),
 'Only actual ready character attention receives a direct priority action; other attention remains on its destination, never Event rewards');
const attentionLabel=account.slice(account.indexOf('const attentionLabel='),account.indexOf('const attention='));
const attentionBadge=account.slice(account.indexOf('const attention='),account.indexOf('const attentionPriority:'));
const attentionTotal=account.slice(account.indexOf('const attentionTotal='),account.indexOf('return <ScrollView'));
for(const source of [attentionLabel,attentionBadge,attentionTotal]){
 ok(source.length>0&&!/id\s*===\s*['"]Events['"]|eventRewardCount|eventClaimCount/.test(source),
  'No Event reward label, badge or count can enter the Account attention rail');
}
ok(app.includes('const characterSlotReady=readyCharacterSlot(state);')&&app.includes('characterSlotReady={characterSlotReady}')&&app.includes("kind:'character_slot_ready',unread:characterSlotReady!==undefined"),
 'Activity attention derives from actual roster creation eligibility, never a generic activity or event reward');
ok(attentionLabel.includes("if(id==='Activity'&&characterSlotReady)return characterRosterText(language,'Character slot {count} is ready. Create your next character.'")&&
 attentionBadge.includes("if(id==='Activity'&&characterSlotReady)return <AttentionDot")&&attentionTotal.includes("Number(!!characterSlotReady&&!lockedReason('Activity'))"),
 'Activity attention is labeled and counted only for a genuinely ready, available character slot');

ok(eventHub.includes('readyClaims={readyClaims}')&&eventHub.includes('<EventRewardTrail')&&eventHub.includes('onClaimAllRewards'),
 'Event rewards remain discoverable and claimable in the Event Hub');

ok(inspector.includes('<GameModalSurface visible={true}')&&inspector.includes('reduceMotion={state.settings.reduceMotion}'),
 'Item Quick Inspect uses shared accessibility, safe area, keyboard and reduce-motion modal shell');
ok(!inspector.includes('<Modal visible transparent'),
 'Do not reintroduce standalone modal that bypasses the shared sheet layout');
ok(inspector.includes('const model=useMemo(()=>itemId?itemInspectModel(state,itemId,instanceId,source):undefined,[state,itemId,instanceId,source])'),
 'Opening expandable item sections does not recompute item inspection');
ok(inspector.includes('prioritizeItemSources(model.sources)'),
 'Item sources stay sorted by actionable navigation readiness');

ok(confirmation.includes('<GameModalSurface visible={visible} presentation="dialog"')&&confirmation.includes('stackActions=width<360||fontScale>=1.25'),
 'All confirmation modals retain the shared responsive layout and safe area behavior');
ok(confirmation.includes('surface:{maxWidth:460,padding:spacing.md')&&confirmation.includes('actions:{flexDirection:\'row\',gap:spacing.sm'),
 'Confirmation sheets keep a compact maximum width and button spacing');
console.log('PASS: actionable claim indicators and common compact item modal integration');
