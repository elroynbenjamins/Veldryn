import {Platform} from 'react-native';
import {APP_BUILD_INFO} from '../app-build';
declare const process:{env:Record<string,string|undefined>};
export type ReleasePolicyPlatform='android'|'other'|'ios';
export function selectReleasePolicyPlatform(os:string,channel:string,enabled:boolean):ReleasePolicyPlatform{
  if(os==='android')return 'android';
  // Staging-only opt-in. Production and existing builds keep their legacy lane.
  if(os==='ios'&&channel==='staging'&&enabled)return 'ios';
  return 'other';
}
export const releasePolicyPlatform=selectReleasePolicyPlatform(
  Platform.OS,APP_BUILD_INFO.releaseChannel,process.env.EXPO_PUBLIC_IOS_RELEASE_POLICY_V1==='true');
