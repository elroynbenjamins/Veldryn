const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),React=require('react');
const {act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const app=path.resolve(__dirname,'..'),source=rel=>fs.readFileSync(path.join(app,'src',rel),'utf8');
const compile=(rel,deps)=>{const sandbox={exports:{},require:n=>{if(!(n in deps))throw Error('Missing '+n+' for '+rel);return deps[n]},console,Date,Promise,Error};vm.runInNewContext(ts.transpileModule(source(rel),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,sandbox);return sandbox.exports;};
const products=compile('content/commerce-products.ts',{});
const comparisonData=compile('content/commerce-comparison.ts',{'./commerce-products':products});
const comparisonI18n=compile('i18n/store-comparison.ts',{});
assert.equal(comparisonData.commerceComparisonComplete(),true,'Every exact catalog perk is mapped exactly once');
assert.equal(comparisonData.commerceComparisonRows().length,13);
for(const lang of ['de','es','nl','it','fr','ru','tr','id','pt','zh'])for(const key of ['Membership benefits comparison','Per membership','Offline reserve','Inventory slots','Bank slots','Waiting queue slot','Active Forge slot','Solid name colors','Dungeon Combat Replay Speed'])assert.notEqual(comparisonI18n.storeComparisonText(lang,key),key,`${lang}: ${key}`);
const readyOwnership={vip:true,vipPlus:false,supporter:false,supporterExpiresAt:null};
const premiumProductRows=compile('core/commerce-presentation.ts',{'../../../../backend/src/shared/commerce-policy':{purchaseEligibilityError(){}},'./account-entitlements':{},'./types':{}}).premiumProductRows;
const translate=(a,p={})=>String(a??'').replace(/\{(\w+)\}/g,(_,k)=>String(p[k]??''));
let viewport={width:390,height:844,fontScale:1},keyboardListener,scrolls=[],mounts=0,unmounts=0;
const ScrollView=React.forwardRef((props,ref)=>{React.useImperativeHandle(ref,()=>({scrollTo:opts=>scrolls.push(opts)}));return React.createElement('ScrollView',props,props.children)});
const native={Pressable:'Pressable',Text:'Text',View:'View',TextInput:'TextInput',Image:'Image',KeyboardAvoidingView:'KeyboardAvoidingView',ScrollView,StyleSheet:{create:x=>x,hairlineWidth:1},Platform:{OS:'android'},Keyboard:{dismiss(){},addListener(_,fn){keyboardListener=fn;return {remove(){keyboardListener=undefined}}}},useWindowDimensions:()=>viewport};
const theme={dark:true,good:'#8fa',goodSurface:'#173',accent:'#acf',line:'#333',lineStrong:'#444',panel:'#123',panel2:'#234',panelRaised:'#345',muted:'#aaa',text:'#fff',warning:'#fb8',warningSurface:'#430',special:'#f9a',specialSurface:'#425',inputBg:'#000'};
const Button=({title,children,...props})=>React.createElement('Pressable',props,React.createElement('Text',null,title),children);
const Modal=({visible,children})=>visible?React.createElement('View',{testID:'modal'},children):null;
const ModalHeader=({title,onClose})=>React.createElement('View',null,React.createElement('Text',null,title),React.createElement(Button,{title:'Header close',onPress:onClose}));
const common={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':native,'../theme/ThemeContext':{useGameTheme:()=>theme},'../theme/theme':{spacing:{md:12},typography:{title:{},body:{},bodyStrong:{},caption:{}},radii:{md:10}},'../theme/gameplay-identity-v2':{gameplayAccentV2:()=>theme.accent},'../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},'../i18n/content-text':{contentText:(_,x)=>x},'../i18n/account':{accountText:(_,x,p)=>translate(x,p)},'../i18n/recent-screens':{recentScreenText:(_,x)=>x},'../i18n/commerce-display-de':{commerceDisplayText:(_,x,p)=>translate(x,p)},'../i18n/duration-format':{timeUnits:(_,x)=>x},'../i18n/profile':{profileText:(_,x)=>x},'../i18n/store-comparison':comparisonI18n,'../i18n/game-error-text':{gameErrorText:(_,e)=>String(e.message)},'./CommerceProductBadge':{CommerceProductBadge:()=>null},'../components/GameButton':{GameButton:Button},'./GameButton':{GameButton:Button},'./GameModalSurface':{GameModalSurface:Modal,GameModalHeader:ModalHeader},'../components/GameModalSurface':{GameModalSurface:Modal,GameModalHeader:ModalHeader},'../content/commerce-products':products,'../content/commerce-comparison':comparisonData,'../core/commerce-presentation':{premiumProductRows},'../core/release-flags':{PROFILE_COSMETICS_STORE_RELEASED:true},'../theme/resource-assets':{resourceIconSource:id=>({uri:id})},'../components/LineworkIcon':{LineworkIcon:()=>null},'../components/StoreCosmeticsCatalog':{StoreCosmeticsCatalog:()=>React.createElement('Text',null,'Cosmetics catalog')},'../components/GameUiV2':{TabsV2:({options,onChange})=>React.createElement('View',null,options.map(o=>React.createElement(Button,{key:o.id,title:o.label,onPress:()=>onChange(o.id)})))}};
const row=compile('components/CommerceProductRow.tsx',common),compare=compile('components/CommerceBenefitsComparison.tsx',common);
const {CommerceCatalog}=compile('components/CommerceCatalog.tsx',{...common,'./CommerceProductRow':row,'./CommerceBenefitsComparison':compare});
const buys=[];let signedIn=true,owned=readyOwnership,ready=true;
const price=id=>'Native '+id,planPrice=id=>'Native '+id;
function Billing({state}){React.useEffect(()=>{mounts++;return()=>{unmounts++;}},[]);return React.createElement(CommerceCatalog,{language:'en',owned,checking:false,signedIn,ready,textScale:state.settings.textScale,price,supporterPlanPrice:planPrice,supporterPlanAvailable:plan=>plan!=='quarterly',available:()=>true,onBuy:(...args)=>buys.push(args)});}
const {StoreScreen}=compile('screens/StoreScreen.tsx',{...common,'../components/GooglePlayCommercePanel':{GooglePlayCommercePanel:Billing}});
const text=n=>n.findAllByType('Text').map(t=>t.children.filter(c=>typeof c==='string'||typeof c==='number').join('')).join(' ');
const button=(root,needle)=>root.findAllByType('Pressable').find(p=>text(p).includes(needle)&&!p.props.disabled);
const modal=root=>root.findByProps({testID:'modal'});
const state={settings:{language:'en',reduceMotion:true,textScale:1}};
const flush=()=>new Promise(r=>setImmediate(r));
async function main(){
 let r,resolveRedeem,codes=[];const receipt={grant:'gift',message:'Verified gift',rewards:[{id:'a',label:'Frostbell Tokens',quantity:500,iconId:'FROSTBELL_TOKEN'},{id:'b',label:'Aurora Chimes',quantity:2,iconId:'AURORA_CHIME'}]};
 const props={state,onChange(){},online:true,onRedeemCode:code=>{codes.push(code);return new Promise(resolve=>{resolveRedeem=resolve})}};
 await act(async()=>{r=create(React.createElement(StoreScreen,props))});
 assert.equal(r.root.findAllByType('TextInput').length,1);assert.match(text(r.root),/Redeem code.*Your account benefits.*VIP.*VIP\+.*Supporter.*Membership benefits comparison/);
 assert.doesNotMatch(text(r.root),/Dungeon Combat Replay Speed/);assert.equal(mounts,1);
 let disclosure=button(r.root,'Membership benefits comparison');assert.equal(disclosure.props.accessibilityState.expanded,false);await act(async()=>disclosure.props.onPress());assert.match(text(r.root),/Dungeon Combat Replay Speed/);assert.equal(button(r.root,'Membership benefits comparison').props.accessibilityState.expanded,true);
 await act(async()=>button(r.root,'Membership benefits comparison').props.onPress());
 const input=r.root.findByType('TextInput');
 const layout=r.root.findAllByType('View').find(v=>v.props.onLayout);await act(async()=>{layout.props.onLayout({nativeEvent:{layout:{y:72}}});input.props.onFocus();keyboardListener();});assert.equal(scrolls.at(-1).y,64,'Focus scrolls to the actual redeem section, not end');
 await act(async()=>input.props.onChangeText(' frostfall2026 '));assert.equal(r.root.findByType('TextInput').props.value,'frostfall2026');
 await act(async()=>{button(r.root,'Redeem').props.onPress();r.root.findByType('TextInput').props.onSubmitEditing();await flush()});assert.deepEqual(codes,['FROSTFALL2026']);assert.equal(r.root.findByType('TextInput').props.editable,false);
 await act(async()=>{resolveRedeem(receipt);await flush()});assert.match(text(modal(r.root)),/Rewards claimed.*Verified gift.*Frostbell Tokens.*500.*Aurora Chimes.*2/);assert.equal(modal(r.root).findAllByType('Image').length,2);await act(async()=>button(modal(r.root),'Continue').props.onPress());assert.equal(r.root.findByType('TextInput').props.value,'');
 // Switch tabs without unmounting billing / listener subscriptions.
 await act(async()=>button(r.root,'Cosmetics').props.onPress());assert.match(text(r.root),/Cosmetics catalog/);assert.equal(mounts,1);assert.equal(unmounts,0);
 await act(async()=>button(r.root,'Memberships').props.onPress());assert.equal(mounts,1);
 const product=id=>r.root.findAllByType('Pressable').find(p=>p.props.accessibilityLabel?.startsWith('View '+id+' benefits'));
 await act(async()=>product('VIP').props.onPress());assert.ok(modal(r.root).findAllByType('Pressable').some(p=>p.props.disabled&&text(p)==='Owned'));await act(async()=>button(modal(r.root),'Header close').props.onPress());
 await act(async()=>product('Supporter').props.onPress());const plans=modal(r.root).findAllByType('Pressable').filter(p=>p.props.accessibilityRole==='radio');assert.equal(plans.length,3);assert.equal(plans[1].props.disabled,true);assert.equal(plans[1].props.accessibilityState.disabled,true);assert.equal(buys.length,0);
 await act(async()=>plans[2].props.onPress());assert.equal(modal(r.root).findAllByType('Pressable').filter(p=>p.props.accessibilityRole==='radio')[2].props.accessibilityState.checked,true);assert.match(text(modal(r.root)),/Native semi_annual/);
 await act(async()=>button(modal(r.root),'Subscribe').props.onPress());assert.deepEqual(buys,[['supporter_monthly','semi_annual']]);
 // Larger in-game scale (not just OS font) falls back to authored full benefit lists and stacked redeem.
 const scaled={...state,settings:{...state.settings,textScale:1.4}};
 await act(async()=>r.update(React.createElement(StoreScreen,{...props,state:scaled})));
 const inputStyle=r.root.findByType('TextInput').props.style;assert.ok(inputStyle.some(s=>s&&s.width==='100%'));
 await act(async()=>button(r.root,'Membership benefits comparison').props.onPress());assert.match(text(r.root),/\+1 waiting activity slot \(3 total\)/);
 // Missing session, unavailable checkout, and offline redemption all remain fail-closed.
 signedIn=false;owned=undefined;ready=false;
 await act(async()=>r.update(React.createElement(StoreScreen,{...props,state:scaled,onRedeemCode:undefined})));
 assert.ok(r.root.findAllByType('Pressable').some(p=>p.props.disabled&&text(p)==='Redeem'));await act(async()=>product('Supporter').props.onPress());assert.ok(modal(r.root).findAllByType('Pressable').some(p=>p.props.disabled&&text(p)==='Checking…'));assert.equal(buys.length,1);
 await act(async()=>r.unmount());assert.equal(unmounts,1);
 console.log('PASS: actual Store entry, direct keyboard-safe single-flight redemption and receipt, persistent billing, collapsed/expanded exact benefits, responsive scale, native plan/ownership guard');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
