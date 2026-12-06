// Where Apple commerce may run, and which App Store environments each place accepts.
// This is the one list every Apple module consults; nothing else names a project.
//
//   staging     Apple Sandbox only.
//   production  Apple Production. Sandbox as well only while `sandboxOnProduction`
//               is attested: App Review and TestFlight buy with Sandbox accounts
//               against the production backend, and those purchases are free.
//               Leave it off unless a review or TestFlight round needs it.
//
// Adding a project or an environment here is a payment-path change: review it.
const STAGING='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const PRODUCTION='https://nyjwigipamnvpdvpauuv.supabase.co';
// App Store Connect numeric app ID. Apple's verifier requires it for Production.
export const APPLE_APP_ID=6841435363;
export const appleEnvironmentKnown=environment=>environment==='Sandbox'||environment==='Production';
export const appleDeploymentKnown=supabaseUrl=>supabaseUrl===STAGING||supabaseUrl===PRODUCTION;
// Ordered: the first entry is tried first when the environment is not yet known.
export function appleDeploymentEnvironments(config){
 if(config?.supabaseUrl===STAGING)return ['Sandbox'];
 if(config?.supabaseUrl===PRODUCTION)return config.sandboxOnProduction===true?['Production','Sandbox']:['Production'];
 return [];
}
