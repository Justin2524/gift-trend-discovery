import { existingCatalogIndex } from './existing-catalog-index'
import { Definition, normalize } from './canonicalize'
export function dedupe(d: Definition, index = existingCatalogIndex()) {
 const exact = index.filter(g => d.families.includes(g.family) || [g.id,g.name,g.nameZh,g.family,...g.aliases].some(v=>[d.id,d.nameZh,...d.aliases].some(a=>normalize(v)===normalize(a))))
 const near = exact.length ? [] : index.filter(g => d.nearFamilies.includes(g.family) ||
   ([g.nameZh,g.name].some(n=>d.aliases.some(a=>normalize(a).length>=4 && (normalize(n).includes(normalize(a)) || normalize(a).includes(normalize(n)))))))
 const selected = exact.length ? exact : near
 return {catalogMatch: exact.length ? 'existing' as const : near.length ? 'nearDuplicate' as const : 'newCandidate' as const,
 existingGiftIds: selected.map(g=>g.id).sort(), existingFamilyIds:[...new Set(selected.map(g=>g.family))].sort()}
}
