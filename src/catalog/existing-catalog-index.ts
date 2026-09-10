import fs from 'node:fs'
import path from 'node:path'
import { safeFact } from '../extract/pii-filter'
export interface CatalogGift {
 id:string; family:string; name:string; nameZh:string; aliases:string[]; category:string;
 interests:string[]; purposes:string[]; minPrice:number; maxPrice:number
}
// Research vocabulary, not a recommendation model or production gift dataset.
export const knownInterests=new Set(['music','tech-gadgets','collectibles','games'].map(s=>'tag-interest-'+s))
export const knownPurposes=new Set(['practical-support','celebrate','comfort'].map(s=>'tag-purpose-'+s))
export function existingCatalogIndex():CatalogGift[] {
 const file=process.env.GTD_CATALOG_FILE
 if(!file) return []
 const resolved=path.resolve(file),stat=fs.statSync(resolved)
 if(!stat.isFile() || stat.size>1024*1024) throw new Error('Invalid local catalog size')
 const data=JSON.parse(fs.readFileSync(resolved,'utf8'))
 const invalid=()=>{throw new Error('Invalid local catalog; see docs/architecture.md')}
 if(!data || Object.keys(data).some(k=>!['schemaVersion','synthetic','gifts'].includes(k)) || data.schemaVersion!==1 || typeof data.synthetic!=='boolean' || !Array.isArray(data.gifts) || data.gifts.length>2000) invalid()
 const ids=new Set<string>()
 for(const g of data.gifts) {
  if(!g || typeof g!=='object' || Array.isArray(g) || Object.keys(g).some(k=>!['id','family','name','nameZh','aliases','category','interests','purposes','minPrice','maxPrice'].includes(k))) invalid()
  for(const key of ['id','family','name','nameZh','category']) if(typeof g[key]!=='string'||!safeFact(g[key],80)||/[<>\r\n]/.test(g[key])) invalid()
  if(!/^[a-z][a-z0-9_-]{0,79}$/.test(g.id)||!/^[a-z][a-z0-9_-]{0,79}$/.test(g.family)||ids.has(g.id)) invalid()
  ids.add(g.id)
  if(!Array.isArray(g.aliases)||g.aliases.length>20||g.aliases.some((s:unknown)=>typeof s!=='string'||!safeFact(s,80)||/[<>\r\n]/.test(s))) invalid()
  for(const [key,allowed] of [['interests',knownInterests],['purposes',knownPurposes]] as const) if(!Array.isArray(g[key])||g[key].length>8||g[key].some((s:unknown)=>typeof s!=='string'||!allowed.has(s))) invalid()
  if(!Number.isFinite(g.minPrice)||!Number.isFinite(g.maxPrice)||g.minPrice<0||g.maxPrice<g.minPrice||g.maxPrice>100000) invalid()
 }
 return data.gifts
}
