/** Golden no-authority replay fixture, captured from the shared engine as it
 * shipped at 2.0.5 (commit af8116b, before the engine-v2-review fork was
 * collapsed into it), re-captured once for 2.0.6 boss interrupt resolve — a
 * recorded balance decision, applying to bosses alone; see the interrupt
 * handler in engine.ts. The engine must reproduce these byte-for-byte whenever
 * no authority is supplied, so every gated 2.0 addition stays dark until its
 * own gate is set. Regenerate ONLY with a recorded balance decision.
 *
 * The target below is a FROZEN copy of Rootbound Heart as it stood at that
 * commit, not the live one. These rows exist to catch engine drift, so they
 * must not move when content is tuned: a balance change to the real boss is a
 * balance change, and reading it here as engine drift would be a false alarm
 * that teaches everyone to regenerate the fixture. Keep this literal still. */
import {strict as assert} from "node:assert";
import {createHash} from "node:crypto";
import {simulateCombat} from "../../engine";
import {launchPlayer} from "../../content/launch-combat";
import type {CombatantDefinition,CombatInput} from "../../types";

/** Rootbound Heart, exactly as it shipped at 2.0.5. Do not retune. */
const frozenRootboundHeart=():CombatantDefinition=>({id:'BOSS_EXP_ROOT',name:'Rootbound Heart',
 team:'enemies',role:'enemy',level:25,boss:true,basicAttackMs:2700,basicAttackCoeff:.82,
 stats:{maxHp:42000,attackPower:520,healingPower:0,defense:1000,accuracy:720,evasion:120,
  critChance:.05,critMultiplier:1.5,haste:.02},
 abilities:[
  {id:'ROOT_SLAM',name:'Root Slam',cooldownMs:8000,castTimeMs:1000,target:'current_target',
   priority:80,interruptible:false,effects:[{kind:'damage',coeff:1.5,damageType:'nature'}]},
  {id:'BRIAR_PULSE',name:'Briar Pulse',cooldownMs:11000,castTimeMs:1400,target:'all_enemies',
   priority:90,interruptible:true,effects:[{kind:'damage',coeff:.78,damageType:'nature'},
    {kind:'dot',coeff:.16,damageType:'nature',durationMs:6000,tickMs:2000}]},
  {id:'THORN_RAGE',name:'Thorn Rage',cooldownMs:18000,castTimeMs:0,target:'self',priority:70,
   effects:[{kind:'buff',tag:'damage_done',value:.12,durationMs:7000}]},
 ],
 phases:[
  {id:'ROOT_PHASE_60',hpPct:.60,target:'all_enemies',
   effects:[{kind:'damage',coeff:.38,damageType:'nature'},
    {kind:'dot',coeff:.10,damageType:'nature',durationMs:6000,tickMs:2000}]},
  {id:'ROOT_PHASE_30',hpPct:.30,target:'self',
   effects:[{kind:'buff',tag:'damage_done',value:.20,durationMs:30000}]},
 ]});

const GOLDEN=[
 {seed:"golden-0",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"03a9f832c18833ee5365bfe82a7e22df"},
 {seed:"golden-0",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"6af1d05cedbd6cd7df8d2f480125262b"},
 {seed:"golden-0",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"ce25365463d7c1391f5ec1fc99b2c4f4"},
 {seed:"golden-0",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"63dd7b348a1c632a7264811415a82132"},
 {seed:"golden-0",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"9b33d56eb506470568910ca85e7f95de"},
 {seed:"golden-0",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"81c748454a7fe7f88e52fd28a95701c9"},
 {seed:"golden-0",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"e50aae3c804ed5ac7faf615c3a7ad0d3"},
 {seed:"golden-0",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"cf20d7fe06b927f47b9d9beb5831d9fc"},
 {seed:"golden-0",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"1fe117010b944c73483b1b852b4a1fe5"},
 {seed:"golden-0",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"d192f9a35c33613bfe0083922afc9be6"},
 {seed:"golden-0",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"0f14719a52220067159c28acbf8b39ac"},
 {seed:"golden-0",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"d2074a73dc8f0fad971b199bf8d8fea5"},
 {seed:"golden-1",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"108aa8584e8682392fd1371342a77511"},
 {seed:"golden-1",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"1d2adb070ed5eaef60fa5d3ab771e807"},
 {seed:"golden-1",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"bf6acf0c973edbd5bbd794d58224237d"},
 {seed:"golden-1",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"dd3cf4e440c67a04cce255e2bcc29adf"},
 {seed:"golden-1",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"d7fae2c6190d153a065e18660e8ef7b8"},
 {seed:"golden-1",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"c5b97e934f03dc903c5f6d98495c14ee"},
 {seed:"golden-1",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"998928cc7203b1b1f4514b05ed4579ba"},
 {seed:"golden-1",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"85bb5c3fed0e14e921aa09e25950727b"},
 {seed:"golden-1",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"79a05d29838205d6dea97b89c1938e8a"},
 {seed:"golden-1",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"60c825d173df660950e217fd6f95331e"},
 {seed:"golden-1",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"c78333c3c826995c69fd550d89aa730e"},
 {seed:"golden-1",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"7a96027e7bbc80a3cbca80f1fc0e53b2"},
 {seed:"golden-2",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"6527198a65919a8a03291330b69548e7"},
 {seed:"golden-2",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"d67bf10bf2424bffd5d23310ec37e5c8"},
 {seed:"golden-2",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"8b3d906b38f085154124a55fe314e9bc"},
 {seed:"golden-2",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"f21a434f5e975bae5c2f0a91dc748131"},
 {seed:"golden-2",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"25dd9c977e022e2c14938a1f79ab3a38"},
 {seed:"golden-2",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"3ee398134e530b45fe09c5d6617994b5"},
 {seed:"golden-2",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"ac5a65ec95cb6a097653765cf87cd621"},
 {seed:"golden-2",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"519913c45706f8a5d5fa90189fe5565b"},
 {seed:"golden-2",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"9f53d4f1fff0805e48ade7bf1c0d7d6f"},
 {seed:"golden-2",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"3c5e2425fbc608df3581d0226e83cfee"},
 {seed:"golden-2",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"f029e17eae64622d7d5f3dbce843e393"},
 {seed:"golden-2",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"078cc4dc48a281899fd6ddcaa13e37cd"},
 {seed:"golden-3",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"777f557b13bffa99cd8bf94596ff87e2"},
 {seed:"golden-3",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"933f8380facbbeeaed8c0fc0ffc3614d"},
 {seed:"golden-3",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"17d9dd8c973f417be6ffba5eedc75bc2"},
 {seed:"golden-3",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"e7685b5054c04d5f688100aaffe3c5a1"},
 {seed:"golden-3",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"9df9fcfc41c98fdae4d3b63c897e1e50"},
 {seed:"golden-3",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"0ac374ebd6749b8479cbd21a85702bf1"},
 {seed:"golden-3",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"3055ea4ff3e98ba629a8182fd621691e"},
 {seed:"golden-3",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"42d94c7e708090475d9b1152a004afbf"},
 {seed:"golden-3",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"cacc10469007164b2536002121a7a496"},
 {seed:"golden-3",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"0382f46b57bf85dd643dbe086793b5f4"},
 {seed:"golden-3",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"2b1579f458180f63140cea70d82ff8bd"},
 {seed:"golden-3",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"db8b546ced6f9d3a5031c9966daed97f"},
 {seed:"golden-4",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"ed7e00432d2945e716a221f0ee2273e5"},
 {seed:"golden-4",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"c0b9d1333ccfe2f1e6acf7fbbf007988"},
 {seed:"golden-4",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"5136ea5e07da00173541965a0bb22fd5"},
 {seed:"golden-4",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"f55c273aad1ee79152dfb6b11f4bb7b1"},
 {seed:"golden-4",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"c196a843cefe95ff6555255b23841898"},
 {seed:"golden-4",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"bed1ed605d6e326ef208057f0e08d92f"},
 {seed:"golden-4",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"1bfb15546b8d92c2bc6b205bb1866b15"},
 {seed:"golden-4",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"4c65f598b0a8ab51cb12e71265988901"},
 {seed:"golden-4",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"16cf9cc4424ec6e7f3a0629c09e7727a"},
 {seed:"golden-4",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"6aadfbb172b2e8d269963782912c5efd"},
 {seed:"golden-4",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"4ff55230bef9f855231fda9fb4748c7c"},
 {seed:"golden-4",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"3e1c903d8e5e4fb3d8bad9ecb7ce3b3f"},
] as const;

let checked=0;
for(const row of GOLDEN){
 const players=row.squad.map(id=>launchPlayer(id,row.level));
 const input:CombatInput={seed:row.seed,players,enemies:[frozenRootboundHeart()],maxDurationMs:30000,
  ...(row.qmode?{enemyDamageProfile:"qmode-v1" as const}:{})};
 const original=JSON.stringify(input);
 const r=simulateCombat(input);
 const digest=createHash("sha256").update(JSON.stringify({victory:r.victory,durationMs:r.durationMs,reason:r.reason,events:r.events})).digest("hex").slice(0,32);
 assert.equal(digest,row.digest,
  "no-authority replay drift: seed="+row.seed+" qmode="+row.qmode+" level="+row.level+" squad="+row.squad.join("+"));
 assert.equal(JSON.stringify(input),original,"engine may not mutate caller-owned input");
 checked++;
}
assert.equal(checked,60,"every golden row must run");
console.log("PASS "+checked+" golden no-authority replays reproduced");
