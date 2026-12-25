import {registerRootComponent} from 'expo';
import {Platform} from 'react-native';
import {installCrashCapture} from './src/online/crash-reporter';
// Installed before the app module loads so errors thrown during startup are captured too.
installCrashCapture();
// Explicit developer-only fixture entry; normal and release builds use App.
const App=Platform.OS==='web'&&process.env.EXPO_PUBLIC_BROWSER_REVIEW==='1'
  ?require('./src/dev/BrowserReview').default
  :__DEV__&&process.env.EXPO_PUBLIC_VISUAL_QA==='1'
  ?(process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='intro-v2'
    ?require('./src/dev/IntroV2Review').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='ui-v2-shell'
    ?require('./src/dev/GameShellV2Review').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='combat-art'
    ?require('./src/dev/CombatArtReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='boards'
    ?require('./src/dev/BoardExperienceReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='guild-pve'
    ?require('./src/dev/GuildPveReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='event-rewards'
    ?require('./src/dev/EventRewardReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='luxe-showcase'
    ?require('./src/dev/LuxeShowcaseReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='profile-frame'
    ?require('./src/dev/GloamwardProfileReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='profile-cosmetics'
    ?require('./src/dev/ProfileCosmeticsReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='profile-cosmetics-store'
    ?require('./src/dev/ProfileCosmeticsStoreReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='companions'
    ?require('./src/dev/CompanionScreenReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='expeditions'
    ?require('./src/dev/ExpeditionBoardReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='welcome-back'
    ?require('./src/dev/WelcomeBackReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='world-boss'
    ?require('./src/dev/WorldBossScreenReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='market'
    ?require('./src/dev/MarketReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='party-events'
    ?require('./src/dev/PartyEventVisualReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='class-codex'
    ?require('./src/dev/ClassCodexReview').default
    :process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='store'
    ?require('./src/dev/StoreCaptureReview').default
    :require('./src/dev/NativeVisualReview').default)
  :require('./App').default;
registerRootComponent(App);
