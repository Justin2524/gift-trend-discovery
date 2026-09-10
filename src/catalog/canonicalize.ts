import { existingCatalogIndex } from './existing-catalog-index'
export interface Definition { id: string; nameZh: string; aliases: string[]; examples: string[]; families: string[]; nearFamilies: string[]; interests: string[]; purposes: string[]; price: string[]; evergreen: boolean }
// Lexicon only: inclusion never asserts a current trend. Prices are authored review ranges, not live quotes.
const rows: any[] = [
 ['noise_cancelling_headphones','降噪耳机',['AirPods Pro','Bose QC Ultra','Sony WH-1000XM6','Sony noise cancelling headphones','noise cancelling headphones','降噪耳机'],['AirPods Pro','Bose QC Ultra','Sony WH-1000XM6'],['headphones'],[],['music','tech-gadgets'],['practical-support'],['CNY 300–2500']],
 ['collectible_cards','收藏卡牌',['收藏卡牌','球星卡','宝可梦卡','宝可梦收藏卡','游戏王卡牌','topps nba','collectible cards','trading cards'],['NBA cards','Pokémon cards'],[],[],['collectibles','games'],['celebrate'],['CNY 50–500']],
 ['blind_boxes','盲盒潮玩',['盲盒','molly','crybaby','labubu','designer toy','ip 潮玩'],['Molly','Crybaby','Labubu'],[],[],['collectibles'],['celebrate'],['CNY 50–300']],
 ['collectible_plush','收藏型毛绒玩偶',['jellycat','ip 毛绒','收藏型毛绒玩偶'],['Jellycat'],[],[],['collectibles'],['comfort'],['CNY 100–600']],
 ['mechanical_keyboard','机械键盘',['机械键盘','mechanical keyboard','magnetic switch keyboard','磁轴键盘'],[],['keyboard'],[],['tech-gadgets'],['practical-support'],['CNY 200–1000']],
]
export function definitions(): Definition[] {
 const curated = rows.map(([id,nameZh,aliases,examples,families,nearFamilies,interests,purposes,price]) => ({id,nameZh,aliases:[...aliases],examples,families:[...families],nearFamilies,interests:interests.map(i=>'tag-interest-'+i),purposes:purposes.map(i=>'tag-purpose-'+i),price,evergreen:false}))
 const families = new Map<string, Definition>()
 for (const g of existingCatalogIndex()) {
   const curatedMatch=curated.find(d=>d.families.includes(g.family) || normalize(d.id)===normalize(g.family))
   if (curatedMatch) {
     curatedMatch.aliases=[...new Set([...curatedMatch.aliases,g.name,g.nameZh,...g.aliases,g.id])]
     curatedMatch.families=[...new Set([...curatedMatch.families,g.family])]
     continue
   }
   const found = families.get(g.family)
   const aliases = [g.name, g.nameZh, ...g.aliases, g.id]
   if (found) { found.aliases.push(...aliases); continue }
   families.set(g.family, {id:g.family.replace(/-/g,'_'),nameZh:g.nameZh,aliases,examples:[],families:[g.family],nearFamilies:[],interests:g.interests,purposes:g.purposes,price:[`CNY ${g.minPrice}–${g.maxPrice}`],evergreen:true})
 }
 return [...curated,...families.values()]
}
export const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g,'')
export function matches(text: string, alias: string) {
 const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
 return /[\u3400-\u9fff]/u.test(alias) ? normalize(text).includes(normalize(alias)) : new RegExp('(?<![a-z0-9])'+escaped+'(?![a-z0-9])','i').test(text)
}
