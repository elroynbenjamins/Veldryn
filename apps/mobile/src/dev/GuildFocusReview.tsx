import {useState} from 'react';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {ScrollView,Text} from 'react-native';
import {GuildFocusPanel} from '../components/GuildFocusPanel';
import {createCharacter,newGame} from '../core/game';
import {GameThemeProvider} from '../theme/ThemeContext';
import {reviewLanguage} from './review-language';
import {GameLanguageProvider} from '../i18n/GameLanguageProvider';
import {resolveTheme} from '../theme/theme';
import type {GuildTokenShopSnapshot} from '../online/guild-token-shop';
import type {GuildSkillsSnapshot} from '../online/guild-skills';

/** Isolated visual fixture: sample guild data, no auth and no Guild Bank writes. */
export default function GuildFocusReview(){
 const query=typeof window==='undefined'?new URLSearchParams():new URLSearchParams(window.location.search);
 const role=query.get('role')==='member'?'member':'officer',C=resolveTheme('obsidian');
 const [state]=useState(()=>{const base=createCharacter(newGame(Date.now()),'IRONWARDEN','Aldric','male');
  return {...base,character:base.character?{...base.character,gold:9100}:base.character,inventory:{...base.inventory,stacks:[...base.inventory.stacks,{itemId:'GUILD_REINFORCED_TIMBER',quantity:40},{itemId:'GUILD_BANNERWEAVE',quantity:12}]}} as typeof base;});
 const shop={guildLevel:3,balance:0,earnedThisWeek:0,weeklyCap:0,cards:[],claimedDailyKinds:[],eventBonuses:[],weeklyRewards:[],
  constructionTemplates:[{id:'construction_forge_1',guildLevel:2,gold:0,materials:[{materialKey:'GUILD_REINFORCED_TIMBER',amount:180},{materialKey:'GUILD_BANNERWEAVE',amount:80}],unlockId:'forge',enabled:true},
   {id:'construction_library_1',guildLevel:2,gold:0,materials:[{materialKey:'GUILD_REINFORCED_TIMBER',amount:140},{materialKey:'GUILD_HERALDIC_DYE',amount:60}],unlockId:'library',enabled:true}],
  construction:[{templateId:'construction_forge_1',completed:false,resources:{GUILD_REINFORCED_TIMBER:96}}],
  bank:{balances:[{resourceId:'GUILD_REINFORCED_TIMBER',amount:30},{resourceId:'GUILD_BANNERWEAVE',amount:61},{resourceId:'gold',amount:14200}],activity:[]}} as unknown as GuildTokenShopSnapshot;
 const skills={guildId:'g',guildLevel:3,role,canUpgrade:role==='officer',totalSkillPoints:3,spentSkillPoints:1,skillPoints:2,bank:[],
  nodes:[{id:'vanguard_boss',name:'Guild Boss',branch:'Vanguard',perTier:2,maxRank:5,rank:1,released:true,costs:[{rank:2,resourceId:'gold',amount:25000},{rank:2,resourceId:'GUILD_FORGED_RIVETS',amount:60}]}]} as GuildSkillsSnapshot;
 return <SafeAreaProvider><GameThemeProvider themeId="obsidian"><GameLanguageProvider language={reviewLanguage()}>
  <ScrollView style={{flex:1,backgroundColor:C.bg}} contentContainerStyle={{padding:16,gap:12,maxWidth:500,width:'100%',alignSelf:'center'}} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <Text style={{color:C.muted,fontSize:11}}>ISOLATED UI PREVIEW · SAMPLE GUILD · ?role=member for the member view</Text>
   <GuildFocusPanel scope="review" active playerState={state} preview={{state:{canManage:role==='officer',focus:{kind:'construction',targetId:'construction_forge_1',setAt:new Date().toISOString(),setByName:'Aria',setByRole:'officer'}},shop,skills}}/>
  </ScrollView>
 </GameLanguageProvider></GameThemeProvider></SafeAreaProvider>;
}
