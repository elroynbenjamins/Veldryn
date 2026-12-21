import {supabase} from './supabase';

export type RedeemRewardReceiptItem={
  id:string;
  label:string;
  quantity:number;
  iconId:string;
};
export type RedeemCodeReceipt={
  grant:string;
  message:string;
  rewards:readonly RedeemRewardReceiptItem[];
};

const normalize=(value:string)=>String(value||'').toUpperCase().replace(/\s+/g,'').slice(0,48);
const record=(value:unknown):Record<string,unknown>|null=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
const quantity=(value:unknown)=>{const parsed=Number(value);return Number.isSafeInteger(parsed)&&parsed>0?parsed:0;};

const redeemErrors:Record<string,string>={
  AUTH_REQUIRED:'Sign in before redeeming a code.',
  LINK_ACCOUNT_REQUIRED:'Link your account with an email before redeeming a code.',
  INVALID_REDEEM_CODE:'That redeem code is invalid.',
  REDEEM_LIMIT_REACHED:'That code was already redeemed by this account or reached its claim limit.',
  REDEEM_CODE_NOT_ACTIVE:'That redeem code is not active yet.',
  REDEEM_CODE_EXPIRED:'That redeem code has expired.',
};

const labels:Record<string,string>={
  vip:'VIP access granted.',
  vip_plus:'VIP+ access granted.',
  supporter_1m:'Supporter access granted for 1 month.',
  supporter_3m:'Supporter access granted for 3 months.',
  supporter_6m:'Supporter access granted for 6 months.',
  supporter_lifetime:'Lifetime Supporter access granted.',
  founder_badge:'Founder badge permanently unlocked! Equip it in Customize Profile.',
  frostfall_2026:'Frostfall blessing activated: +10% Skill XP and +10% Gathering Speed for 72 hours!',
  frostfall_2026_gift:'Your Frostfall gift has been added to your account.',
};

function receiptRewards(response:Record<string,unknown>|null,grant:string):RedeemRewardReceiptItem[]{
  const supplied=Array.isArray(response?.rewards)?response.rewards.slice(0,20).flatMap((value,index)=>{
    const row=record(value),count=quantity(row?.quantity);
    if(!row||!count)return [];
    const id=String(row.id??row.iconId??`reward-${index}`).slice(0,96);
    return [{id,label:String(row.label??row.name??id).slice(0,120),quantity:count,iconId:String(row.iconId??row.id??'').slice(0,96)}];
  }):[];
  if(supplied.length)return supplied;
  if(grant==='frostfall_2026_gift'){
    return [
      {id:'frostbell-tokens',label:'Frostbell Tokens',quantity:quantity(response?.eventTokens)||500,iconId:'FROSTBELL_TOKEN'},
      {id:'aurora-chimes',label:'Aurora Chimes',quantity:quantity(response?.auroraChimes)||2,iconId:'AURORA_CHIME'},
    ];
  }
  return [];
}

/** Redeem an official Live-Ops code through the authenticated Supabase RPC. */
export async function redeemCode(rawCode:string):Promise<RedeemCodeReceipt>{
  if(!supabase)throw new Error('Online services are not configured in this build.');
  const code=normalize(rawCode);
  if(code.length<12)throw new Error('Enter a valid redeem code.');
  const {data,error}=await supabase.rpc('redeem_commerce_code_v1',{p_code:code});
  if(error){
    const message=String(error.message||'').toUpperCase();
    const known=Object.entries(redeemErrors).find(([key])=>message.includes(key));
    throw new Error(known?.[1]??'Unable to redeem this code.');
  }
  const response=record(data),grant=String(response?.grant??'');
  return {grant,message:labels[grant]??'Code redeemed successfully.',rewards:receiptRewards(response,grant)};
}
