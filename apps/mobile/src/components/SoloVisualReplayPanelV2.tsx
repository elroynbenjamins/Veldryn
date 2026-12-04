import {useMemo} from 'react';
import {CombatReplayCueLayerV2} from './CombatReplayCueLayerV2';
import {soloVisualAnchorsV2,validateSoloVisualReplayV2} from '../content/solo-visual-replay-v2';
import type {EffectQualityV2} from '../content/skill-effects-v2';
/** Private host adapter, not an authenticated screen or network client.
 * Supply a replay from the authorized server read path and its trusted cursor.
 */
export function SoloVisualReplayPanelV2({payload,expectedEncounterId,serverCursorMs,quality='standard'}:{
 payload:unknown;expectedEncounterId:string;serverCursorMs:number;quality?:EffectQualityV2;
}){
 const replay=useMemo(()=>validateSoloVisualReplayV2(payload,expectedEncounterId),[payload,expectedEncounterId]);
 const anchors=useMemo(()=>replay?soloVisualAnchorsV2(replay):[],[replay]);
 if(!replay||!Number.isSafeInteger(serverCursorMs)||serverCursorMs<0||serverCursorMs>replay.durationMs)return null;
 return <CombatReplayCueLayerV2 encounterId={replay.encounterId} revision={replay.revision} actors={replay.actors} focusActorId={replay.focusActorId} anchors={anchors} events={replay.events} serverCursorMs={serverCursorMs} quality={quality}/>;
}
