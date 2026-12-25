import {countText} from '../i18n/context-text';
import {contentText} from '../i18n/content-text';
import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {profileT,profileText} from '../i18n/profile';
import {localizedItemName} from '../i18n/starter-item-names';
import {ITEMS,type ItemDef} from '../content/items';
import {displaySetBonusText,displayStatPrecise} from '../core/stat-display';
import {useGameplayText} from '../i18n/gameplay';
import {itemDetailContent,itemDetailText} from '../i18n/item-details';
import {gemDisplayIdentityV2} from '../theme/gem-assets-v2';
import {equipmentPouchText} from '../i18n/equipment-pouch-ui';
import {weaponBonusStatText} from '../i18n/weapon-bonus-ux';
import {GemArtwork} from './GemArtwork';
import type {GearSlot} from '../core/types';
import {PROFILE_GEAR_SLOTS,profileGearColumnCount,profileItemStats,profileItemSockets,profileBonusPercent,profileBonusRollDetails,type ProfileEquippedGear} from '../core/profile-equipped-gear';
import {itemRarity,rarityMeta,rarityNameColor} from '../core/item-rarity';
import {radii,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {EquipmentArtwork} from './EquipmentArtwork';
import {profileGearArtworkSize} from '../core/equipment-artwork-layout';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {equipmentSetDef} from '../content/equipment-sets';
import {EquipmentSetStripes} from './EquipmentSetStripes';
import {isLiveSixPieceBonus} from '../core/equipment-set-runtime';

const byItemId=new Map(ITEMS.map(item=>[item.id,item]));
const slotLabels:Record<GearSlot,string>={
 helmet:'Helmet',chest:'Chest',gloves:'Gloves',legs:'Legs',boots:'Boots',
 weapon:'Weapon',offhand:'Offhand',cape:'Cape',amulet:'Amulet',ring:'Ring',
};

function GearIcon({item,rarity,unknown=false,size=38,profileWeaponFit=false}:{item?:ItemDef;rarity?:ProfileEquippedGear['rarity'];unknown?:boolean;size?:number;profileWeaponFit?:boolean}){
 const C=useGameTheme();
 return item?<EquipmentArtwork item={item} rarity={rarity??itemRarity(item)} size={size} framed={false} profileWeaponFit={profileWeaponFit}/>:
 <View style={[icon.empty,{width:size,height:size,borderColor:C.line,backgroundColor:unknown?C.warningSurface:'transparent'}]}>
  <Text style={[icon.emptyMark,{color:unknown?C.warning:C.disabled}]}>{unknown?'?':'◇'}</Text>
 </View>;
}
const icon=StyleSheet.create({
 empty:{alignItems:'center',justifyContent:'center',borderWidth:1,borderStyle:'dashed',borderRadius:5},
 emptyMark:{fontSize:20,lineHeight:25,fontWeight:'700'},
});


/** Read-only equipment inspection. Never exposes inventory, ownership identifiers or gear actions. */
export function ProfileEquippedGearShowcase({gear,reduceMotion=false}:{gear:ProfileEquippedGear[];reduceMotion?:boolean}){
 const language=useGameLanguage(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {gt,gl}=useGameplayText();
 const {width,fontScale}=useWindowDimensions();
 const [panelWidth,setPanelWidth]=useState(0);
 const [selectedSlot,setSelectedSlot]=useState<GearSlot|null>(null);
 // Use the measured panel rather than device width: this also works in narrow chat sheets.
 const availableWidth=panelWidth||width-54;
 const columns=profileGearColumnCount(availableWidth,fontScale);
 const tileWidth=Math.max(1,Math.floor((availableWidth-(columns-1)*4)/columns));
 const equipped=useMemo(()=>new Map(gear.map(row=>[row.slot,row])),[gear]);
 // Close stale inspection if the viewed player's gear or equipped copy changes.
 const signature=JSON.stringify(gear);
 useEffect(()=>{setSelectedSlot(null)},[signature]);
 const selected=selectedSlot?equipped.get(selectedSlot):undefined;
 const item=selected?byItemId.get(selected.itemId):undefined;
 const rarityId=selected?.rarity??(item?itemRarity(item):undefined);
 const rarity=rarityId?rarityMeta(rarityId):undefined;
 const bonusRolls=useMemo(()=>selected?profileBonusRollDetails(selected):[],[selected]);
 const trait=item?.passive;
 const stats=selected?profileItemStats(selected):undefined;
 const baseStats=stats?[{label:'ATK',value:stats.attack},{label:'DEF',value:stats.defense},{label:'HP',value:stats.hp}].filter(row=>row.value!==0):[];
 const sockets=selected?profileItemSockets(selected):[];
 const unknownGemIds=selected?[...new Set([selected.statGemId,selected.effectGemId,...(selected.gemIds??[])].filter((id):id is string=>!!id))].filter(id=>!sockets.some(socket=>socket.id===id)):[];
 const selectedTier=item?/^T([1-9])_/.exec(item.equipmentSetId??'')?.[1]||(item.equipmentTier?String(item.equipmentTier):undefined):undefined;
 const selectedSet=item?equipmentSetDef(item.equipmentSetId):undefined;
 const setCount=useMemo(()=>{
  if(!selectedSet)return 0;
  return gear.filter(row=>selectedSet.itemIds.includes(row.itemId)).length;
 },[selectedSet,gear]);
 const setMilestones=useMemo(()=>{
  if(!selectedSet)return [];
  if(selectedSet.bonusTiers?.length)return selectedSet.bonusTiers;
  return [{pieces:2,text:selectedSet.twoPiece},{pieces:4,text:selectedSet.fourPiece},{pieces:6,text:selectedSet.sixPiece},{pieces:8,text:selectedSet.eightPiece},{pieces:10,text:selectedSet.tenPiece}].filter(m=>m.text&&m.text!=='undefined');
 },[selectedSet]);
 const nextSetMilestone=setMilestones.find(m=>m.pieces>setCount)?.pieces;
 const [showSetBonuses,setShowSetBonuses]=useState(false);
 useEffect(()=>{setShowSetBonuses(false)},[signature]);
 return <View style={s.block}>
  <View style={s.heading}>
   <View style={s.flex}><Text style={s.title}>{profileT(language,'Equipped gear')}</Text><Text style={s.caption}>{profileT(language,'Tap an equipped item to inspect')}</Text></View>
   <View style={s.pill}><Text style={s.count}>{profileT(language,'{count}/10 equipped',{count:gear.length})}</Text></View>
  </View>
  <View onLayout={event=>setPanelWidth(Math.round(event.nativeEvent.layout.width))} style={s.grid}>
   {PROFILE_GEAR_SLOTS.map(slot=>{
    const entry=equipped.get(slot),def=entry?byItemId.get(entry.itemId):undefined;
    const meta=def?rarityMeta(entry?.rarity??itemRarity(def)):undefined;
    const name=profileText(language,slotLabels[slot]);
    const hasFooter=!!(entry?.rank||entry?.statGemId||entry?.effectGemId||entry?.gemIds?.some(id=>id!==entry.statGemId&&id!==entry.effectGemId));
    const description=entry?(def?localizedItemName(language,def.id):entry.itemId):profileT(language,'Empty');
    return <Pressable key={slot} accessibilityRole={entry?'button':'text'} accessibilityLabel={name+': '+description}
     disabled={!entry} onPress={()=>setSelectedSlot(slot)}
     style={({pressed})=>[s.slot,{width:tileWidth},pressed&&s.pressed]}>
     <View style={[s.slotFrame,{width:tileWidth,height:tileWidth},meta&&{borderColor:meta.color,backgroundColor:meta.surface}]}>
     <View style={def&&hasFooter?{transform:[{translateY:-6}]}:undefined}>
      <GearIcon item={def} rarity={entry?.rarity} unknown={!!entry&&!def} size={profileGearArtworkSize(tileWidth,!!def,hasFooter)} profileWeaponFit/>
     </View>
     <View pointerEvents="none" style={s.slotFoot}>
      {entry?.rank?<Text style={s.rankText}>+{entry.rank}</Text>:null}
      {entry?.statGemId?<Text style={s.statGemMark}>S</Text>:null}
      {entry?.effectGemId?<Text style={s.effectGemMark}>E</Text>:null}
      {entry?.gemIds?.some(id=>id!==entry.statGemId&&id!==entry.effectGemId)?<Text style={s.legacyGemMark}>G</Text>:null}
     </View></View>
     <Text style={s.slotName}>{name}</Text>
    </Pressable>;
   })}
  </View>
  {!gear.length?<Text style={s.emptyText}>{profileT(language,'No equipment equipped yet')}</Text>:null}
  <GameModalSurface visible={!!selected} reduceMotion={reduceMotion} onClose={()=>setSelectedSlot(null)} presentation="dialog" surfaceStyle={s.detail}>
   <GameModalHeader domain="social" eyebrow={profileT(language,'Equipped gear')} title={(item?localizedItemName(language,item.id):profileT(language,'Equipment'))+(selected?.rank?' +'+selected.rank:'')} titleColor={rarityId?rarityNameColor(rarityId,C.dark,C.text):C.text} onClose={()=>setSelectedSlot(null)}/>
   {selected?<ScrollView style={s.scroll} contentContainerStyle={s.inspect} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <View style={s.inspectHead}>
     {item?<EquipmentArtwork item={item} rarity={selected.rarity??itemRarity(item)} size={62} framed/>:<GearIcon unknown/>}
     <View style={s.inspectCopy}>
      <Text style={s.detailSlot}>{profileText(language,slotLabels[selected.slot])}{selectedTier?' · T'+selectedTier:''}</Text>
      {rarity?<Text style={[s.rarity,{color:rarity.color}]}>{rarity.symbol} {profileText(language,rarity.label)}</Text>:null}
      {selected.quality!==undefined?<View style={s.qualityBlock}>
       <Text style={s.qualityValue}>{gt('Quality')} Q{selected.quality}/100</Text>
       <View style={s.qualityTrack} accessible={false}><View style={[s.qualityFill,{width:`${selected.quality}%`,backgroundColor:selected.quality>=75?C.good:selected.quality>=40?C.info:C.warning}]}/></View>
      </View>:null}
     </View>
    </View>
    {baseStats.length>0?<View style={s.statIconRow}>{baseStats.map(row=><View key={row.label} style={s.statIconItem} accessible accessibilityLabel={itemDetailText(language,row.label)+': '+displayStatPrecise(row.value)}>
     <View style={[s.statGlyph,row.label==='ATK'?s.statGlyphAtk:row.label==='DEF'?s.statGlyphDef:s.statGlyphHp]}><Text style={[s.statGlyphText,row.label==='ATK'?s.statGlyphAtkText:row.label==='DEF'?s.statGlyphDefText:s.statGlyphHpText]}>{row.label==='ATK'?'⚔':row.label==='DEF'?'⛊':'♥'}</Text></View>
     <Text style={s.statIconValue}>{displayStatPrecise(row.value)}</Text>
    </View>)}</View>:null}
    {!stats?<Text style={s.help}>{profileT(language,'Equipment details unavailable')}</Text>:null}
    {bonusRolls.length>0?<View style={s.statBlock}>
     <Text style={s.detailCaption}>{equipmentPouchText(language,'RANDOM BONUS ROLLS')} · {bonusRolls.length}</Text>
     <View style={s.bonusPanel}>{bonusRolls.map(roll=><View key={roll.stat} style={s.bonusCompactGroup}>
      <View style={s.bonusRow}>
       <Text style={s.bonusLabel}>{weaponBonusStatText(language,roll.stat)}</Text>
       <Text accessibilityLabel={profileBonusPercent(roll.percent)+(roll.rollQuality?' · '+profileText(language,rarityMeta(roll.rollQuality).label):'')} style={[s.bonusValue,roll.rollQuality?{color:rarityNameColor(roll.rollQuality,C.dark,C.muted)}:undefined]}>{profileBonusPercent(roll.percent)}</Text>
      </View>
      {roll.rollProgress!==undefined?<View style={s.rollTrack} accessible={false}><View style={[s.rollFill,{width:`${roll.rollProgress}%`,backgroundColor:roll.rollQuality?rarityNameColor(roll.rollQuality,C.dark,C.text):C.info}]}/></View>:null}
      {roll.range?<Text style={s.rollRange}>{gt('Bonus range')}: +{(roll.range[0]/100).toFixed(1)}%–+{(roll.range[1]/100).toFixed(1)}%{roll.rollQuality?' · '+profileText(language,rarityMeta(roll.rollQuality).label):''}</Text>:null}
     </View>)}</View>
    </View>:null}
    {trait?<View style={s.statBlock}><Text style={s.detailCaption}>{equipmentPouchText(language,'INNATE TRAIT')}</Text><Text style={s.gemLine}>{contentText(language,trait)}</Text></View>:null}
    {item?.type==='gear'||sockets.some(socket=>socket.id)||unknownGemIds.length>0?<View style={s.gemBlock}>
     <View style={s.socketHeading}><Text style={s.detailCaption}>{gt('SOCKETS')}</Text>{selected.inspectionKnown&&!unknownGemIds.length?<Text style={s.detailSlot}>{sockets.filter(socket=>socket.id).length}/2</Text>:null}</View>
     {sockets.map(socket=><View key={socket.kind} style={s.socketRow}>
      {socket.id&&gemDisplayIdentityV2(socket.id)?<GemArtwork itemId={socket.id} size={34} framed={false}/>:<View style={s.emptySocket}><Text style={s.detailSlot}>◇</Text></View>}
      <View style={s.flex}><Text style={s.detailSlot}>{profileT(language,socket.kind==='stat'?'Stat gem':'Effect gem')}</Text>
       <Text style={s.gemLine}>{socket.id?localizedItemName(language,socket.id):profileT(language,selected.inspectionKnown&&!unknownGemIds.length?'Empty':'Unavailable')}</Text>
       {socket.detail?<Text style={s.bonusValue}>{contentText(language,socket.detail)}</Text>:null}</View>
     </View>)}
     {unknownGemIds.map(id=><Text key={id} style={s.gemLine}>{byItemId.has(id)?localizedItemName(language,id):id.replace(/_/g,' ')}</Text>)}
    </View>:null}
    {selectedSet?<View style={s.setBlock}>
     <Pressable accessibilityRole="button" accessibilityState={{expanded:showSetBonuses}} onPress={()=>setShowSetBonuses(v=>!v)} style={s.setHeader}>
      <View style={s.flex}>
       <Text style={[s.detailCaption,{color:selectedSet.accent}]}>{profileText(language,'Set bonuses')}</Text>
       <Text style={s.gemLine}>{profileText(language,selectedSet.name)}</Text>
       <Text style={s.detailSlot}>{countText(language,setMilestones.filter(m=>m.pieces<=setCount).length,profileText(language,'Active'))} · {nextSetMilestone?profileT(language,'Next bonus at {count} pieces',{count:nextSetMilestone}):profileT(language,'All set milestones reached')}</Text>
      </View>
      <Text style={s.detailSlot}>{setCount}/{selectedSet.itemIds.length}</Text>
      <Text style={s.detailSlot}>{showSetBonuses?'⌃':'›'}</Text>
     </Pressable>
     <EquipmentSetStripes count={setCount} total={selectedSet.itemIds.length} next={nextSetMilestone} accent={selectedSet.accent} marker={C.warning} empty={C.line} label={gt('Set progress')}/>
     {showSetBonuses?setMilestones.map(row=>{
      const pending=row.pieces===6&&!isLiveSixPieceBonus(selectedSet);
      const active=row.pieces<=setCount&&!pending;
      return <View key={row.pieces} style={s.setBonusRow}>
       <Text style={[s.bonusLabel,{color:active?C.good:pending?C.warning:C.muted}]}>{contentText(language,'{count} pieces',{count:row.pieces})} · {profileText(language,row.pieces>setCount?'Locked':pending?'Not active yet':active?'Active':'Locked')}</Text>
       <Text style={s.detailSlot}>{profileText(language,displaySetBonusText(row.text))}</Text>
      </View>;
     }):null}
    </View>:null}
    <Text style={s.readOnly}>{profileT(language,'View only · Equipment belongs to this player')}</Text>
   </ScrollView>:null}
  </GameModalSurface>
 </View>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 block:{gap:8,padding:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
 heading:{flexDirection:'row',alignItems:'center',gap:7},
 flex:{flex:1,minWidth:0},
 title:{fontSize:11,fontWeight:'800',letterSpacing:.15,color:C.accent},
 caption:{fontSize:9,lineHeight:13,color:C.muted,marginTop:2},
 pill:{paddingHorizontal:7,paddingVertical:4,borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.panel},
 count:{fontSize:9,color:C.text,fontWeight:'800'},
 grid:{flexDirection:'row',flexWrap:'wrap',columnGap:4,rowGap:5,alignItems:'stretch'},
 slot:{alignItems:'center',gap:3},
 slotFrame:{position:'relative',aspectRatio:1,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel,overflow:'hidden'},
 slotName:{fontSize:8,lineHeight:11,fontWeight:'800',color:C.muted,textAlign:'center'},
 slotFoot:{position:'absolute',bottom:2,left:2,right:2,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:3},
 rankText:{fontSize:8,fontWeight:'900',color:C.accent},
 statGemMark:{fontSize:8,fontWeight:'900',color:C.info},
 effectGemMark:{fontSize:8,fontWeight:'900',color:C.special},
 legacyGemMark:{fontSize:8,fontWeight:'900',color:C.good},
 pressed:{opacity:.72},
 emptyText:{fontSize:9,color:C.muted,textAlign:'center'},
 detail:{gap:8},scroll:{flexShrink:1},
 inspect:{gap:11,paddingTop:3,paddingBottom:4},
 inspectHead:{flexDirection:'row',alignItems:'center',gap:11},
 inspectCopy:{flex:1,minWidth:0,gap:3},
 detailSlot:{fontSize:10,color:C.muted,fontWeight:'900'},
 rarity:{fontSize:12,fontWeight:'900'},
 tags:{flexDirection:'row',gap:5,flexWrap:'wrap',marginTop:3},
 tag:{fontSize:9,color:C.accent,fontWeight:'900',paddingHorizontal:6,paddingVertical:3,borderRadius:5,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 statBlock:{gap:5,borderTopWidth:1,borderTopColor:C.line,paddingTop:9},
 detailCaption:{fontSize:10,fontWeight:'900',letterSpacing:.6,color:C.accent},
 qualityTrack:{height:4,borderRadius:3,backgroundColor:C.line,overflow:'hidden'},
 qualityFill:{height:4,backgroundColor:C.accent,borderRadius:3},
 qualityBlock:{gap:3},
 qualityValue:{fontSize:10,color:C.muted,fontWeight:'900'},
 bonusPanel:{padding:8,gap:7,borderWidth:1,borderColor:C.good,borderRadius:radii.sm,backgroundColor:C.panel2},
 bonusCompactGroup:{gap:3},
 bonusRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,minHeight:24},
 bonusLabel:{flex:1,minWidth:0,fontSize:12,color:C.text,fontWeight:'700'},
 bonusValue:{fontSize:12,color:C.good,fontWeight:'900',fontVariant:['tabular-nums']},
 rollTrack:{height:3,borderRadius:2,backgroundColor:C.line,overflow:'hidden'},
 rollFill:{height:3,borderRadius:2},
 rollRange:{fontSize:9,lineHeight:13,color:C.muted},
 setBlock:{gap:6,borderTopWidth:1,borderTopColor:C.line,paddingTop:9},
 setHeader:{flexDirection:'row',alignItems:'center',gap:8},
 setBonusRow:{gap:2,paddingVertical:3},
 socketHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 socketRow:{flexDirection:'row',alignItems:'center',gap:9,padding:7,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
 emptySocket:{width:34,height:34,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:radii.sm},
 statIconRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-evenly',borderTopWidth:1,borderTopColor:C.line,paddingTop:9},
 statIconItem:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4,flex:1},
 statGlyph:{width:20,height:20,borderRadius:4,alignItems:'center',justifyContent:'center'},
 statGlyphText:{fontSize:11,fontWeight:'900'},
 statGlyphAtk:{backgroundColor:'rgba(255,107,107,0.12)'},
 statGlyphDef:{backgroundColor:'rgba(98,184,255,0.12)'},
 statGlyphHp:{backgroundColor:'rgba(73,200,115,0.12)'},
 statGlyphAtkText:{color:'#ff6b6b'},
 statGlyphDefText:{color:'#62b8ff'},
 statGlyphHpText:{color:'#49c873'},
 statIconValue:{fontSize:13,color:C.text,fontWeight:'900',fontVariant:['tabular-nums']},
 help:{fontSize:10,lineHeight:15,color:C.muted},
 gemBlock:{gap:5,borderTopWidth:1,borderTopColor:C.line,paddingTop:9},
 gemLine:{fontSize:11,lineHeight:17,color:C.text},
 readOnly:{fontSize:10,lineHeight:15,color:C.muted,textAlign:'center',marginTop:5},
 });}
