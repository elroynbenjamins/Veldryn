/**
 * Screen-only rollout boundary. These are developer previews, NOT gameplay or
 * commerce release flags. Never infer server readiness from a rendered screen.
 */
export type FeatureHubPreviewRoute='WorldBossPreview'|'PartyEventPreview'|'PlayerMarketPreview'|'TrainingGroundsPreview';

declare const process:{env:Record<string,string|undefined>};
export const TRAINING_GROUNDS_PREVIEW_ENABLED=typeof __DEV__!=='undefined'&&__DEV__===true&&process.env.EXPO_PUBLIC_TRAINING_GROUNDS_PREVIEW==='true';
export const FEATURE_HUB_PREVIEW_ROUTES:readonly FeatureHubPreviewRoute[]=[
  'WorldBossPreview','PartyEventPreview','PlayerMarketPreview',
  ...(TRAINING_GROUNDS_PREVIEW_ENABLED?['TrainingGroundsPreview' as const]:[]),
];

export function isFeatureHubPreviewRoute(route:string):route is FeatureHubPreviewRoute{
  return FEATURE_HUB_PREVIEW_ROUTES.some(item=>item===route);
}

/** Keep navigation and offline activities alive while reclaiming vertical space. */
export function featureHubShellPolicy(route:string,guildEventPageOpen=false){
  const immersive=isFeatureHubPreviewRoute(route)||route==='Events'||route==='WorldBoss'||(route==='Guild'&&guildEventPageOpen);
  return {
    hideActivityBar:immersive,
    hideGlobalChatDock:immersive,
    showLocalPartyChatDock:route==='PartyEventPreview',
  } as const;
}

/** The explicit overlay may still serve Party previews, but cannot leak into Events, patch notes or non-ranking World Boss surfaces. */
export function featureHubChatOverlayAllowed(route:string,worldBossRankingsVisible=false){
  return route!=='Events'&&route!=='PatchNotes'&&(route!=='WorldBoss'||worldBossRankingsVisible);
}

/** Debug builds only. Not a substitute for Market/World Boss/Party Event server gates. */
export const FEATURE_HUB_QA_ENABLED=typeof __DEV__!=='undefined'&&__DEV__===true;
