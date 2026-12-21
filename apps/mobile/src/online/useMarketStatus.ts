import {useEffect,useState} from 'react';
import {loadMarketStatus} from './market';

/**
 * Whether the Market entry should appear at all.
 *
 * The answer is the server's: `market_status_v18` reads the runtime guard, so
 * closing the Market is one SQL statement and the navigation entry disappears
 * on the next open. A signed-out or offline player sees no entry, because they
 * could not trade anyway.
 */
export function useMarketOpen(online:boolean):boolean{
 const [open,setOpen]=useState(false);
 useEffect(()=>{
  let active=true;
  if(!online){setOpen(false);return;}
  void loadMarketStatus().then(status=>{if(active)setOpen(status.enabled);});
  return()=>{active=false;};
 },[online]);
 return open;
}
