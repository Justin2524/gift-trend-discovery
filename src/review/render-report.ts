import { manualCycle } from '../manual/cycles'
import type { GiftTrendCandidate, TrendEvidence } from '../schema'
const clean=(value:unknown)=>String(value).replace(/[<>`\[\]\\]/g,'').replace(/[\r\n]/g,' ')
export function renderReport(summary:any,candidates:GiftTrendCandidate[],evidence:TrendEvidence[]) {
 const sections: [string,(c:GiftTrendCandidate)=>boolean][]=[
 ['A. New catalog candidates',c=>c.reviewStatus==='catalogCandidate' && c.trendType!=='seasonal'],
 ['B. Existing gifts with rising trend',c=>c.catalogMatch==='existing' && c.trendType==='rising' && c.reviewStatus!=='rejected'],
 ['C. Seasonal signals',c=>c.trendType==='seasonal' && c.reviewStatus!=='rejected'],
 ['D. Observed but insufficient evidence',c=>c.reviewStatus!=='rejected' && c.reviewStatus!=='catalogCandidate' && c.trendType!=='seasonal' && !(c.catalogMatch==='existing' && c.trendType==='rising')],
 ['E. Rejected / duplicate',c=>c.reviewStatus==='rejected']]
 return ['# Gift Trend Discovery Report','',`Run: ${summary.runId}; status: ${summary.status}`,'',
 'CN mainland focus. Owner review required. No automatic Catalog import or recommendation score changes.',
 evidence.some(e=>e.intelligence?.acquisitionMode==='manual') ? 'Mixed confidence /100: recency 10 + source reliability 20 + independence 20 + evidence strength 15 + persistence 15 + cross-source type bonus 10 + gift relevance 10. AI consensus is Tier 3 support, never authority.' : 'Confidence /100: recency 20, independence 30, frequency 10, quantified growth 15, cross-run persistence 15, gift relevance 10.',
 'Only dated evidence in the last 90 days validates trends; repeated 304 content does not validate persistence. Seasonal signals expire with that window and never boost runtime scores.',
 '', '## Manual Intelligence Due','',JSON.stringify(summary.manualCycle||manualCycle(summary.runId)), 'Requires Owner action. Taobao AI and Xiaohongshu AI: use prompts manually. Ranking review is optional. No platform is opened or contacted.',
 '', '## AUTOMATED SOURCES','',...evidence.filter(e=>e.intelligence?.acquisitionMode!=='manual').map(e=>`- ${clean(e.publisher)}: ${e.extractedGiftTerms.join(', ')}`),
 '', '## MANUAL INTELLIGENCE','',...evidence.filter(e=>e.intelligence?.acquisitionMode==='manual').map(e=>`- ${e.intelligence!.synthetic?'[SYNTHETIC] ':''}${clean(e.intelligence!.provider)} | ${e.extractedGiftTerms.join(', ')} | ${e.intelligence!.trendDirection} | ${e.intelligence!.evidenceStrength} | reliability ${e.intelligence!.sourceReliability} | cycle ${e.intelligence!.cycleId}`),
 '', '## CROSS-SOURCE CONSENSUS','',...candidates.map(c=>`- ${clean(c.nameZh)}: ${c.independentSourceCount} independent families; ${c.reviewStatus}; ${c.confidence}/100; ${c.catalogMatch}`),
 '', '## Run metrics','', '```json',JSON.stringify(summary,null,2),'```',
 ...sections.flatMap(([title,filter])=>['',`## ${title}`,'',...candidates.filter(filter).flatMap(c=>[
 `### ${clean(c.nameZh)} (${c.id})`,'',`Status: ${c.reviewStatus}; trend: ${c.trendType}; confidence: ${c.confidence}/100`,
 `Catalog: ${c.catalogMatch}; gifts: ${c.existingGiftIds.join(', ') || 'none'}; families: ${c.existingFamilyIds.join(', ') || 'none'}`,
 `Mapping: ${c.interests.join(', ')} / ${c.purposes.join(', ')} / ${c.possiblePriceBands.join(', ')}`,
 ...c.why.map(w=>'- '+clean(w)),...(c.rejectionReason?['- '+clean(c.rejectionReason)]:[]),
 ...evidence.filter(e=>c.evidenceIds.includes(e.id)).map(e=>`- ${e.sourceUrl?'['+clean(e.pageTitle)+']('+e.sourceUrl+')':clean(e.pageTitle)} — ${e.publishedAt || 'publication date unknown'}; ${clean(e.publisher)}; ${e.intelligence?.acquisitionMode||'approvedWeb'}`),''])]),''].join('\n')
}
