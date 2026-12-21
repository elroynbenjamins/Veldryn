import { strict as assert } from 'node:assert';
import { launchPlayer } from '../../combat/content/launch-combat';
import { generateCoopRouteGraph } from '../route-generation';
import { initialPersistentRunState, merchantOffers, purchaseMerchantOffer, resolveCoopNode } from '../node-resolution';
import type { CoopRouteNode } from '../../../shared/coop-types';

/** Route generation stopped placing merchant rooms: their supplies had nothing
 * to be spent on, so the kind is filtered out of every new graph. The resolver
 * stays, because saved in-progress graphs still contain merchant nodes and
 * must still be playable, so this is what it has to keep working against.
 * The fixture is built here rather than hunted for in a generated route, which
 * is why this suite used to fail: it searched 100 graphs and found none. */
const player=launchPlayer('Ironwarden',25), players=[player], runId='merchant-regression', secret='merchant-secret';
const graph=generateCoopRouteGraph(secret,'EXP_001',runId,'content-v1','balance-v1');
assert.equal(graph.nodes.some(node=>node.kind==='merchant'),false,
 'merchant rooms are back in generated routes: resolve this fixture from the route again');
const sample=graph.nodes.find(node=>node.kind!=='entry'&&node.kind!=='boss')!;
const merchant:CoopRouteNode={...sample,nodeId:'merchant-1',kind:'merchant',
 contentId:'ROOT_MERCHANT_WAYPOST',nextNodeIds:[]};
let state=initialPersistentRunState(players);state={...state,resources:5};
const resolved=resolveCoopNode({runId,serverSecret:secret,node:merchant,players,state});
assert.equal(resolved.success,true);state=resolved.state;
assert.equal(resolved.summary.kind,'merchant');
assert.equal(resolved.summary.resourcesDelta,0);
assert.equal(resolved.summary.healedHp,0);
const offers=merchantOffers(merchant.contentId);assert.equal(offers.length,3);
const purchased=purchaseMerchantOffer({runId,node:merchant,actorId:player.id,offerId:offers[0].id,state,players});
assert.equal(purchased.state.resources,3);assert.deepEqual(purchased.state.personalEffects[player.id]?.boons,[`${merchant.contentId}:merchant_boon`]);
assert.equal(purchased.summary.resourcesDelta,-2);assert.equal(purchased.summary.boonCount,1);assert.equal(purchased.summary.artifactCount,0);
let duplicate='';try{purchaseMerchantOffer({runId,node:merchant,actorId:player.id,offerId:offers[0].id,state:purchased.state,players});}catch(error){duplicate=error instanceof Error?error.message:String(error)}
assert.equal(duplicate,'merchant_offer_already_purchased');
let poor='';try{purchaseMerchantOffer({runId,node:merchant,actorId:player.id,offerId:offers[1].id,state:{...purchased.state,resources:2},players});}catch(error){poor=error instanceof Error?error.message:String(error)}
assert.equal(poor,'insufficient_run_resources');
console.log('merchant tests passed');
