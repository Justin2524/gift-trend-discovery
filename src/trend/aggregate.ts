import { assessConsensus } from './reliability'
import type { GiftTrendCandidate, TrendEvidence } from '../schema'
import { DAY } from '../config/policy'
import { definitions } from '../catalog/canonicalize'
import { dedupe } from '../catalog/semantic-dedupe'
import { knownInterests, knownPurposes } from '../catalog/existing-catalog-index'
// Union-find handles transitive syndication: A shares report with B, B shares statistics with C.
export function independentGroups(evidence: TrendEvidence[]) {
 const metricAliases:Record<string,string>={'销量':'sales','订单量':'orders','成交额':'transactions','交易额':'transactions','需求':'demand'}
 const periodAliases:Record<string,string>={'同比':'yearOnYear','环比':'monthOnMonth'}
 const manualPresent=evidence.some(e=>e.intelligence?.acquisitionMode==='manual')
 const parent=evidence.map((_,i)=>i)
 const root=(i:number):number=>parent[i]===i?i:(parent[i]=root(parent[i]))
 const seen=new Map<string,number>()
 evidence.forEach((e,i)=>{
   const semanticStatistics=manualPresent?e.signals.filter(s=>s.growth!==null&&s.metric&&s.period).map(s=>'statistic:'+JSON.stringify([s.canonicalType,metricAliases[s.metric!]||s.metric,s.growth,periodAliases[s.period!]||s.period])):[]
   const keys=[...semanticStatistics,...(manualPresent&&e.sourceUrl?['host:'+new URL(e.sourceUrl).hostname.toLowerCase().replace(/^www\./,'')]:[]),...(e.publisher?['publisher:'+e.publisher.toLowerCase()]:[]), ...(e.intelligence?['family:'+e.intelligence.sourceFamily]:e.domain&&manualPresent?['family:host:'+e.domain.replace(/^www\./,'')]:[]), ...(e.originPublisher?['publisher:'+e.originPublisher]:[]),
     ...(e.reportName?['report:'+e.reportName.normalize('NFKC').replace(/\s/g,'')]:[]),
     ...(e.originUrl?['url:'+e.originUrl]:[]),...(e.sourceUrl?['url:'+e.sourceUrl]:[]),
     ...(e.statisticsFingerprint?['statistics:'+e.statisticsFingerprint]:[])]
   for (const key of keys) { const previous=seen.get(key); if(previous!==undefined) parent[root(i)]=root(previous); else seen.set(key,i) }
 })
 return [...new Set(evidence.map((_,i)=>root(i)))].map(r=>evidence.filter((_,i)=>root(i)===r))
}
export function independentCount(evidence:TrendEvidence[]) {return independentGroups(evidence).length}
export function aggregate(evidence: TrendEvidence[], now: string, successfulRuns: string[]): GiftTrendCandidate[] {
 const time=Date.parse(now), runTimes=successfulRuns.map(Date.parse).filter(Number.isFinite).sort((a,b)=>a-b)
 return definitions().flatMap(d=>{
   const all=evidence.filter(e=>e.extractedGiftTerms.includes(d.id))
   if(!all.length) return []
   const recent=all.filter(e=>e.publishedAt && time-Date.parse(e.publishedAt)>=0 && time-Date.parse(e.publishedAt)<=90*DAY)
   const independent=independentCount(recent)
   const signals=recent.flatMap(e=>e.signals.filter(s=>s.canonicalType===d.id))
   const hasGrowth=signals.some(s=>s.growth!==null && s.growth>0)
   const growing=recent.filter(e=>e.signals.some(s=>s.canonicalType===d.id && s.growth!==null && s.growth>0))
   // Two consecutive successful biweekly runs, each with a distinct fresh article, not repeated polling.
   const lastTwo=runTimes.slice(-2)
   const firstRunEvidence=growing.filter(e=>e.runIds.some(r=>Date.parse(r)===lastTwo[0]))
   const secondRunEvidence=growing.filter(e=>e.runIds.some(r=>Date.parse(r)===lastTwo[1]) && Date.parse(e.publishedAt!)>lastTwo[0])
   const freshPair=firstRunEvidence.some(first=>secondRunEvidence.some(second=>
     first.sourceUrl!==second.sourceUrl &&
     !(first.reportName && first.reportName===second.reportName) &&
     !(first.originUrl && first.originUrl===second.originUrl) &&
     !(first.statisticsFingerprint && first.statisticsFingerprint===second.statisticsFingerprint)))
   const persistent=lastTwo.length===2 && lastTwo[1]-lastTwo[0]>=14*DAY && lastTwo[1]-lastTwo[0]<=29*DAY && freshPair
   const authority=recent.some(e=>e.sourceRiskLevel==='A' && e.signals.some(s=>s.canonicalType===d.id && s.growth!==null && s.growth>0))
   const hasManual=recent.some(e=>e.intelligence?.acquisitionMode==='manual')
   const consensus=assessConsensus(independentGroups(recent),now,persistent,d.id)
   const valid=hasManual?consensus.valid:independent>=3 || authority && independent>=2 || persistent
   const qualitativeRising=hasManual && !consensus.conflict && recent.some(e=>e.intelligence?.trendDirection==='rising')
   const match=dedupe(d)
   const giftContext=signals.some(s=>s.giftContext)
   const trendType: GiftTrendCandidate['trendType']=signals.some(s=>s.shortLived)?'fad':signals.some(s=>s.seasonal)?'seasonal':(hasGrowth||qualitativeRising)?'rising':'evergreen'
   const interests=d.interests.filter(i=>knownInterests.has(i)), purposes=d.purposes.filter(i=>knownPurposes.has(i))
   const age=recent.length?Math.min(...recent.map(e=>(time-Date.parse(e.publishedAt!))/DAY)):Infinity
   let confidenceBreakdown:Record<string,number>={recency:age<=30?20:age<=90?10:0,independentSources:Math.min(30,independent*10),frequency:Math.min(10,new Set(recent.map(e=>e.sourceUrl)).size*2),quantifiedEvidence:hasGrowth?15:0,persistence:persistent?15:0,giftRelevance:giftContext?10:0}
   if(hasManual) confidenceBreakdown={recency:age<=30?10:age<=90?5:0,sourceReliability:consensus.sourceReliability,independence:consensus.independence,evidenceStrength:consensus.evidenceStrength,persistence:consensus.persistence,crossSourceTypeBonus:consensus.crossSourceTypeBonus,giftRelevance:giftContext?10:0}
   let reviewStatus: GiftTrendCandidate['reviewStatus']=valid?'validated':(hasManual?consensus.observed:independent>=2)?'observed':'discovered'
   if(!hasManual && !valid && all.some(e=>e.runIds.some(r=>all.some(other=>other.id!==e.id && other.runIds.some(s=>Math.abs(Date.parse(r)-Date.parse(s))>=14*DAY))))) reviewStatus='observed'
   let rejectionReason: string|null=null
   if(match.catalogMatch==='nearDuplicate') rejectionReason='duplicate: related existing family; Owner review required'
   else if(!recent.length) rejectionReason='weak evidence: missing or stale publication date'
   else if(trendType==='fad') rejectionReason='fad: no supported lasting trend'
   else if(!giftContext || !interests.length || !purposes.length || !d.price.length) rejectionReason='cannot map to recommendation model or gift context'
   if(rejectionReason) reviewStatus='rejected'
   else if(valid && match.catalogMatch==='newCandidate') reviewStatus='catalogCandidate'
   return [{id:d.id,canonicalType:d.id,nameZh:d.nameZh,region:'CN' as const,trendType,interests,purposes,possiblePriceBands:d.price,examples:d.examples.slice(0,3),
    sourceCount:new Set(recent.map(e=>e.sourceUrl||e.intelligence?.sourceFamily||e.id)).size,independentSourceCount:independent,
    firstSeenAt:all.map(e=>e.fetchedAt).sort()[0],lastSeenAt:all.map(e=>e.fetchedAt).sort().at(-1)!,
    confidence:Object.values(confidenceBreakdown).reduce((a,b)=>a+b,0),confidenceBreakdown,evidenceIds:all.map(e=>e.id).sort(),...match,reviewStatus,rejectionReason,
    why:[...(hasManual?[`manual ${consensus.manualCount}; automated ${consensus.automatedCount}; ${consensus.aiConsensus?'Tier 3 AI consensus (not authority)':'no recent multi-platform AI consensus'}`,consensus.persistent?'manual/automated cross-cycle persistence':'no cross-cycle persistence',consensus.conflict?'conflicting rising/falling claims; validation blocked':'directions not conflicting',consensus.hard?'independent hard evidence available':'AI/weak signals alone cannot validate']:[]),`${independent} independent recent sources; ${recent.length} recent article versions`,authority?'high-authority quantified evidence':'no high-authority quantified evidence',persistent?'consecutive biweekly fresh evidence':'cross-run persistence not established',giftContext?'explicit gift context':'gift context missing','Price bands are authored estimates; Owner review required; no catalog writes']}]
 }).sort((a,b)=>a.id.localeCompare(b.id))
}
