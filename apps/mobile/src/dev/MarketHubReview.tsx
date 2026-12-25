/** Developer-only: the Market board with the real staging answer, captured 2026-12-23: 27 resource kinds, 487 gear
 * kinds, the ten listings actually on the board and one unclaimed delivery. */
import {MarketHubScreen} from '../screens/MarketHubScreen';
import type {GameState} from '../core/types';
import marketFixture from './market-review-fixture.json';

export default function MarketHubReview({state}:{state:GameState}){
 return <MarketHubScreen state={state} online onRefresh={async()=>{}} preview={marketFixture as never}/>;
}
