/** Four stable, equally flexible filter controls when standard text and width permit.
 * Width is the measured row, not the physical screen. Long translated titles
 * and either system/game text scaling reflow instead of compressing type. */
export function equipmentMarketFilterColumns(width:number,textScale:number,titles:readonly string[]):1|2|4{
 if(width<210||textScale>=1.8)return 1;
 const longest=Math.max(0,...titles.map(title=>Array.from(title).length));
 if(width<310||textScale>=1.3||(longest>=10&&width<380))return 2;
 return 4;
}
