import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {sha256} from '@noble/hashes/sha256';
import {bytesToHex} from '@noble/hashes/utils';
import {resolveAndFreezeLoadout,type AuthoritativeLoadoutRecord} from '../loadout-snapshots';

// Preserve the current live hash implementation: test actual frozen snapshots
// against the Node reference AND portable UTF-8 SHA-256, not a new live helper.
const portable=(value:string)=>bytesToHex(sha256(new TextEncoder().encode(value)));
const node=(value:string)=>createHash('sha256').update(value).digest('hex');
const canonical=(value:unknown):string=>{
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 if(value!==null&&typeof value==='object'){
  const record=value as Record<string,unknown>;
  return '{'+Object.keys(record).sort((a,b)=>a.localeCompare(b))
   .map(key=>JSON.stringify(key)+':'+canonical(record[key])).join(',')+'}';
 }
 return JSON.stringify(value);
};
const samples=['','abc','Veldryn','Frostfall ❄','日本語','🛡️','a\ud800b','\udc00',JSON.stringify({id:'QA_🛡',revision:3})];
for(const value of samples)assert.equal(portable(value),node(value));
assert.equal(portable('abc'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

function recordFor(displayName:string,revision:number):AuthoritativeLoadoutRecord{
 return {accountId:'qa-account',characterId:'qa-hero',classId:'IRONWARDEN',
  loadoutId:'qa-loadout',revision,characterLevel:25,combatPower:2500,
  dungeonUnlocked:true,legalEquipment:true,
  stats:{characterId:'qa-hero',classId:'IRONWARDEN',displayName,level:25,
   maxHp:5200,attackPower:420,healingPower:180,defense:1500,accuracy:680,
   evasion:180,critChance:.1,critMultiplier:1.5,haste:0},
  abilities:[],capabilities:['threat','defense']};
}
const freeze=(record:AuthoritativeLoadoutRecord,expectedRevision=record.revision)=>
 resolveAndFreezeLoadout({accountId:record.accountId,characterId:record.characterId,
  loadoutId:record.loadoutId,expectedRevision,minLevel:10,syncLevel:25,
  repository:{getOwnedLoadout:()=>record}});
const hashes=new Set<string>();
for(const displayName of samples){
 const record=recordFor(displayName,3),snapshot=freeze(record);
 const {snapshotHash,...payload}=snapshot;
 assert.equal(snapshotHash,node(canonical(payload)));
 assert.equal(snapshotHash,portable(canonical(payload)));
 assert.equal(freeze(record).snapshotHash,snapshotHash,'same revision and snapshot must be deterministic');
 assert.notEqual(freeze({...record,revision:4}).snapshotHash,snapshotHash,'revision changes must invalidate queued hash');
 const reordered={...record,stats:Object.fromEntries(Object.entries(record.stats).reverse()) as typeof record.stats};
 assert.equal(freeze(reordered).snapshotHash,snapshotHash,'object insertion order must not affect digest');
 assert.throws(()=>freeze(record,2),/invalid_loadout_revision/);
 hashes.add(snapshotHash);
}
assert.equal(hashes.size,samples.length,'distinct snapshot values must not collide in these fixtures');
console.log('PASS: 9 UTF-8 SHA-256 vectors and actual frozen-loadout byte compatibility, stable order, revision binding and stale rejection');
