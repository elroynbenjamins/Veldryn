import assert from 'node:assert/strict';
import {TALENT_CHANNEL_CAPS as C,talentSynergyBreakdownDraft as breakdown,talentSynergyTotalDraft as total} from '../stat-tree-talent-synergy-draft';
const row=(sourceId:string,amount:number)=>({sourceId,amount});
const close=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-10,actual+' != '+expected);
const oath=row('keystone',.075),carapace=row('major',.04);
close(total([oath,carapace],C.damage_reduction),.095);
close(total([oath,carapace,carapace],C.damage_reduction),.095);
close(total([row('Windrunner',.05),row('Fleetstep',.025)],C.stacking_speed),.0625);
close(total([row('Arcane Overload',.14),row('Astral Lance',.06)],C.outgoing_damage),.17);
close(total([row('Eternal Affliction',.15),row('Black Stitch',.06)],C.ramping_periodic_damage),.18);
close(total([row('Storm Conduit',.15),row('Thunderstone',.06),row('Mountain Thunder',.07)],C.outgoing_damage),.215);
close(total([row('Perfect Shot',.20),row('Eagle Sight',.08)],C.critical_damage),.24);
// Original amounts are independent; caps apply only after deduplication
// and strongest-first ordering. Input ordering never changes the result.
const many=[row('a',.20),row('b',.15),row('c',.12)];
close(total(many,C.outgoing_damage),.25);
assert.deepEqual(breakdown(many,C.outgoing_damage),breakdown([...many].reverse(),C.outgoing_damage));
assert.deepEqual(breakdown([row('z',.1),row('a',.1)],.12).contributions.map(r=>r.sourceId),['a','z']);
close(total(many,.25,.12),.13);
close(total(many,.25,.30),0);
close(total([row('bad',NaN),row('negative',-1),row('good',.05)],.25),.05);
close(total(many,NaN),0);
close(total(many,.25,NaN),0);
close(total([],C.outgoing_damage),0);
// HP and milliseconds also use one shared budget in the caller's units.
close(total([row('Overflowing Light',80),row('Gentle Dawn',35)],120),97.5);
close(total([row('Endless Dance',600),row('Unbroken Tempo',280)],880),740);
// Source-key distinction across actors must be supplied by the adapter.
close(total([row('hero1:guard',.05),row('hero2:guard',.05)],C.damage_reduction),.075);
console.log('PASS: bounded diminishing talent synergy, deduplication, ordering and gem headroom');
