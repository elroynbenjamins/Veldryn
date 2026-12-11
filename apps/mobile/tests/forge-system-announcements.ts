import {readForgeSystemAnnouncement} from '../src/core/forge-system-announcements';

function expect(actual:unknown,expected:unknown,label:string){
 if(actual!==expected)throw new Error(`${label}: expected ${String(expected)}, got ${String(actual)}`);
}
const base={display_name:'Drai',subject_name:'Sunvault Helm',detail:'Q87/100'};
for(const rarity of ['epic','legendary','mythic'] as const){
 const parsed=readForgeSystemAnnouncement({...base,kind:'forge_'+rarity});
 expect(parsed?.characterName,'Drai',rarity+' character name');
 expect(parsed?.equipmentName,'Sunvault Helm',rarity+' item name');
 expect(parsed?.rarity,rarity,rarity+' rarity');
 expect(parsed?.quality,87,rarity+' exact quality');
}
for(const rarity of ['common','uncommon','rare','unknown','']){
 expect(readForgeSystemAnnouncement({...base,kind:'forge_'+rarity}),null,rarity+' never gets an exceptional card');
}
expect(readForgeSystemAnnouncement({...base,kind:'forge_epic',detail:'Q0/100'})?.quality,0,'minimum quality');
expect(readForgeSystemAnnouncement({...base,kind:'forge_mythic',detail:'Q100/100'})?.quality,100,'perfect quality');
for(const detail of ['Q101/100','Q-1/100','Q1.5/100','Q05/100','87/100',null]){
 expect(readForgeSystemAnnouncement({...base,kind:'forge_epic',detail}),null,'invalid quality '+String(detail));
}
expect(readForgeSystemAnnouncement({...base,kind:'forge_epic',display_name:'  '}),null,'no anonymous forge entries');
expect(readForgeSystemAnnouncement({...base,kind:'forge_epic',subject_name:'  '}),null,'no unnamed equipment');
console.log('PASS exceptional forged equipment display parser');

import {liveForgeChatRow,appendLiveForgeChat,mergeLiveForgeChat,readForgeInspectSnapshot,forgeInspectLines} from '../src/core/live-forge-chat';
const liveBase={...base,feed_id:'forge:item-1',account_id:'account-1',kind:'forge_epic',occurred_at:'2026-12-11T10:00:00Z'};
const first=liveForgeChatRow(liveBase);
if(!first)throw Error('valid live forge row missing');
expect(first.sender_name,'System','not a player message');
expect(first.forge.quality,87,'live quality');
expect(liveForgeChatRow({...liveBase,kind:'forge_rare'}),null,'rare not announced');
expect(liveForgeChatRow({...liveBase,feed_id:'not-forge'}),null,'only forge receipt IDs');
expect(liveForgeChatRow({...liveBase,occurred_at:'invalid'}),null,'invalid timestamp');
expect(liveForgeChatRow({...liveBase,subject_name:null}),null,'malformed event');
const second=liveForgeChatRow({...liveBase,feed_id:'forge:item-2',kind:'forge_legendary',occurred_at:'2026-12-11T10:00:05Z'});
if(!second)throw Error('second row missing');
const grouped=appendLiveForgeChat([first],second);
expect(grouped.length,1,'same crafter burst groups into one line');
expect(grouped[0].count,2,'group count');
expect(grouped[0].forge.rarity,'legendary','latest item rarity');
expect(appendLiveForgeChat([first],{...second,account_id:'other'}).length,2,'distinct accounts never group');
expect(appendLiveForgeChat([first],{...second,created_at:'2026-12-11T10:01:00Z'}).length,2,'separate craft windows');
const merged=mergeLiveForgeChat([{id:'chat',created_at:'2026-12-11T09:59:59Z'}],grouped);
expect(merged.map(row=>row.id).join(','),'chat,live:forge:item-2','normal chat remains in chronological order');
let bounded=grouped;
for(let i=0;i<30;i++)bounded=appendLiveForgeChat(bounded,{...first,id:'live:forge:'+i,account_id:'account-'+(i+2)});
expect(bounded.length,20,'session-only memory cap');
console.log('PASS live Forge chat projection, rarity gating, grouping and bounded merge');

const snapshot={statMultiplier:1.75,rolls:[{stat:'critRate',basisPoints:125},{stat:'haste',basisPoints:50}]};
const inspection=readForgeInspectSnapshot(snapshot);
if(!inspection)throw Error('valid inspection missing');
expect(forgeInspectLines(inspection).join('|'),'Base stat multiplier: 1.75×|Crit Rate: +1.25%|Speed: +0.5%','exact public roll values');
expect(readForgeInspectSnapshot({...snapshot,statMultiplier:Infinity}),null,'nonfinite multiplier');
expect(readForgeInspectSnapshot({...snapshot,rolls:[{stat:'unknown',basisPoints:10}]}),null,'unknown stat rejected');
expect(readForgeInspectSnapshot({...snapshot,rolls:[{stat:'critRate',basisPoints:'125'}]}),null,'invalid roll type rejected');
expect(liveForgeChatRow({...liveBase,forge_inspection:snapshot})?.inspection?.rolls[0].basisPoints,125,'actual roll exposed');
expect(liveForgeChatRow(liveBase)?.inspection,null,'old event remains valid without inspection');
console.log('PASS Forge inspection projection');
