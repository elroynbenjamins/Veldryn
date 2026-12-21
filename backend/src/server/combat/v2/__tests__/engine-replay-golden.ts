/** Golden no-authority replay fixture, captured from the shared engine as it
 * shipped at 2.0.5 (commit af8116b, before the engine-v2-review fork was
 * collapsed into it). The engine must reproduce these byte-for-byte whenever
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
 {seed:"golden-0",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"a1b4b7895770b7773e715bf60af323e6"},
 {seed:"golden-0",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"5572ac354d3a07be4594fe202c077397"},
 {seed:"golden-0",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"dd0863d23e83d74e1569254fce20b1a2"},
 {seed:"golden-0",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"efb605730d320679aa067f14f00c9b0f"},
 {seed:"golden-0",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"9b33d56eb506470568910ca85e7f95de"},
 {seed:"golden-0",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"81c748454a7fe7f88e52fd28a95701c9"},
 {seed:"golden-0",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"374833adb312620236462d1964509c04"},
 {seed:"golden-0",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"ff8aea8d003a83ec8d0086998b140e42"},
 {seed:"golden-0",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"0ac4cc963bdcd84f81745d3153f67120"},
 {seed:"golden-0",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"47f9028970f16f89e76c1ef149250020"},
 {seed:"golden-0",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"0f14719a52220067159c28acbf8b39ac"},
 {seed:"golden-0",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"d2074a73dc8f0fad971b199bf8d8fea5"},
 {seed:"golden-1",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"892f27d4c6d57d540772603ae932c92d"},
 {seed:"golden-1",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"a6a62c2ad51a9ca81a096c6a45262c95"},
 {seed:"golden-1",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"2d8881b509c65c4acbe0173c79f03499"},
 {seed:"golden-1",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"b541e0c8cef8b92e1cfc662d480eba32"},
 {seed:"golden-1",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"d7fae2c6190d153a065e18660e8ef7b8"},
 {seed:"golden-1",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"c5b97e934f03dc903c5f6d98495c14ee"},
 {seed:"golden-1",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"0434b15ca962d1ff4d752651a6fb6590"},
 {seed:"golden-1",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"368bb95108cfcb2c3418c752fe310185"},
 {seed:"golden-1",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"1a6b8a7814dc4b3c15291738ff397c51"},
 {seed:"golden-1",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"eda2738a77205d9305e32fb08248150f"},
 {seed:"golden-1",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"c78333c3c826995c69fd550d89aa730e"},
 {seed:"golden-1",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"7a96027e7bbc80a3cbca80f1fc0e53b2"},
 {seed:"golden-2",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"5417602d46a599f883d5c759346de092"},
 {seed:"golden-2",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"952e5b75ef88fcf8e6653243e41e2145"},
 {seed:"golden-2",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"5a35a7c0a4b6400f09718fcd1fa9a111"},
 {seed:"golden-2",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"a83837b4e1a9001062e74c569914b198"},
 {seed:"golden-2",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"25dd9c977e022e2c14938a1f79ab3a38"},
 {seed:"golden-2",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"3ee398134e530b45fe09c5d6617994b5"},
 {seed:"golden-2",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"596b8c10d7f8f413cfc3cb4f8622f8ea"},
 {seed:"golden-2",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"ab3ea64b9f257ce515a9b193b0e4b371"},
 {seed:"golden-2",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"b6408928ff663521372fd37d81a28ad3"},
 {seed:"golden-2",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"3d81340d18f5c79912126ae4636ec344"},
 {seed:"golden-2",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"f029e17eae64622d7d5f3dbce843e393"},
 {seed:"golden-2",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"078cc4dc48a281899fd6ddcaa13e37cd"},
 {seed:"golden-3",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"5923f927777db8d4ef1358726482fd7c"},
 {seed:"golden-3",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"6241955880aca60215496a27626a665d"},
 {seed:"golden-3",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"fad7c5f8106d0199c4323ff1c4683a8c"},
 {seed:"golden-3",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"99893198492aba992942012cc3f1c3db"},
 {seed:"golden-3",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"9df9fcfc41c98fdae4d3b63c897e1e50"},
 {seed:"golden-3",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"0ac374ebd6749b8479cbd21a85702bf1"},
 {seed:"golden-3",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"1c9ac825d4ed0a8d35a603f67c5be756"},
 {seed:"golden-3",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"3fbc020ad6633d5a6f99a6579ba60c11"},
 {seed:"golden-3",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"cd275f631876e8f5749fc123c6e08b5d"},
 {seed:"golden-3",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"b6afa5f04cc50dfc0803074984a01fb0"},
 {seed:"golden-3",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"2b1579f458180f63140cea70d82ff8bd"},
 {seed:"golden-3",qmode:true,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"db8b546ced6f9d3a5031c9966daed97f"},
 {seed:"golden-4",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"13267bd99b7d090cea73672e9a940843"},
 {seed:"golden-4",qmode:false,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"bdbed8ca40e5cb8237b70671150236f8"},
 {seed:"golden-4",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"5a8ba2c1a22358447cc18552d7159fc5"},
 {seed:"golden-4",qmode:false,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"fd011368ac0c0130edc77e3ce97330de"},
 {seed:"golden-4",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:25,digest:"c196a843cefe95ff6555255b23841898"},
 {seed:"golden-4",qmode:false,squad:["Dawnkeeper","Dawnkeeper","Ravager","Ravager"],level:60,digest:"bed1ed605d6e326ef208057f0e08d92f"},
 {seed:"golden-4",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:25,digest:"424b8b5c51d5ddc70695fe7bc6db9bc8"},
 {seed:"golden-4",qmode:true,squad:["Ironwarden","Wayfinder","Ravager","Dawnkeeper"],level:60,digest:"25bc5e080cec9f03f8800a18f773e332"},
 {seed:"golden-4",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:25,digest:"30c47a19894dc796abdefd81f15a941e"},
 {seed:"golden-4",qmode:true,squad:["Bastion","Stonecaller","Dreadguard","Wayfinder"],level:60,digest:"307bcab317540dcb81cc4cc165942230"},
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
