/** Per-use duration, not a stacked or remaining timer. */
export function consumableDurationLabel(seconds:number,language='en'):string{
 if(!Number.isSafeInteger(seconds)||seconds<=0)return '';
 const words:Record<string,readonly [string,string,string,string,string,string]>={
  en:['hour','hours','minute','minutes','second','seconds'],
  de:['Stunde','Stunden','Minute','Minuten','Sekunde','Sekunden'],
  es:['hora','horas','minuto','minutos','segundo','segundos'],
  nl:['uur','uur','minuut','minuten','seconde','seconden'],
  it:['ora','ore','minuto','minuti','secondo','secondi'],
  fr:['heure','heures','minute','minutes','seconde','secondes'],
  tr:['saat','saat','dakika','dakika','saniye','saniye'],
  id:['jam','jam','menit','menit','detik','detik'],
  pt:['hora','horas','minuto','minutos','segundo','segundos'],
  zh:['小时','小时','分钟','分钟','秒','秒'],
 };
 const parts=[Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60];
 const units=words[language]??words.en;
 const ru=[['час','часа','часов'],['минута','минуты','минут'],['секунда','секунды','секунд']];
 return parts.map((value,index)=>{
  if(!value)return '';
  const form=value%100>=11&&value%100<=14?2:value%10===1?0:value%10>=2&&value%10<=4?1:2;
  const unit=language==='ru'?ru[index][form]:units[index*2+(value===1?0:1)];
  return language==='zh'?value+unit:value+' '+unit;
 }).filter(Boolean).join(language==='zh'?'':' ');
}
