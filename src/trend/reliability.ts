import type { TrendEvidence } from '../schema'
import { DAY } from '../config/policy'
export function evidenceQuality(e:TrendEvidence,canonicalType:string) {
 if(e.intelligence) return {strength:e.intelligence.evidenceStrength,reliability:e.intelligence.sourceReliability,type:e.intelligence.sourceType,isAI:e.intelligence.sourceType==='platformAI'}
 const quantified=e.signals.some(s=>s.canonicalType===canonicalType && s.growth!==null && s.growth>0)
 return {strength:e.sourceRiskLevel==='A'&&quantified?'strong': ['A','B'].includes(e.sourceRiskLevel)?'medium':'weak',reliability:e.sourceRiskLevel==='A'?(quantified?1:0.8):e.sourceRiskLevel==='B'?0.6:0.2,type:'news',isAI:false}
}
export function assessConsensus(groups:TrendEvidence[][],now:string,automatedPersistence:boolean,canonicalType:string) {
 const evidence=groups.flat(), time=Date.parse(now)
 const aiGroups=groups.filter(g=>g.some(e=>evidenceQuality(e,canonicalType).isAI))
 const aiConsensus=aiGroups.length>=2 && aiGroups.filter(g=>g.some(e=>evidenceQuality(e,canonicalType).isAI && time-Date.parse(e.intelligence!.observedAt)<=30*DAY)).length>=2
 const qualities=groups.map(group=>{
   const strengths=group.map(e=>evidenceQuality(e,canonicalType))
   return {weight:Math.max(...strengths.map(q=>q.isAI&&aiConsensus?0.6:q.reliability)),
     strong:strengths.some(q=>q.strength==='strong'),medium:strengths.some(q=>['medium','strong'].includes(q.strength)),
     hard:strengths.some(q=>!q.isAI&&['medium','strong'].includes(q.strength))}
 })
 const manual=evidence.filter(e=>e.intelligence?.acquisitionMode==='manual')
 const persistentGroups=groups.filter(group=>group.some(first=>group.some(second=>{
   const a=first.intelligence,b=second.intelligence
   if(!a||!b||a.acquisitionMode!=='manual'||b.acquisitionMode!=='manual'||a.provider!==b.provider||!a.cycleId||!b.cycleId) return false
   if(['publicArticle','publicRanking'].includes(a.sourceType)) {
     if(!second.publishedAt || Date.parse(second.publishedAt)<=Date.parse(a.observedAt) || first.sourceUrl===second.sourceUrl || first.reportName && first.reportName===second.reportName || first.statisticsFingerprint && first.statisticsFingerprint===second.statisticsFingerprint) return false
   }
   const gap=Date.parse(b.observedAt)-Date.parse(a.observedAt)
   return b.cycleId!==a.cycleId && Date.parse(b.cycleId)-Date.parse(a.cycleId)===14*DAY && gap>=14*DAY && gap<=28*DAY && a.trendDirection===b.trendDirection && ['rising','stable'].includes(a.trendDirection||'')
 })))
 const persistent=persistentGroups.length>0||automatedPersistence
 const conflict=evidence.some(e=>e.intelligence?.trendDirection==='rising'||e.signals.some(s=>s.canonicalType===canonicalType&&s.growth!==null&&s.growth>0)) && evidence.some(e=>e.intelligence?.trendDirection==='falling'||e.signals.some(s=>s.canonicalType===canonicalType&&s.growth!==null&&s.growth<0))
 // AI-only (even over many cycles) never validates. At least one independent hard evidence family is required.
 const hard=qualities.some(q=>q.hard)
 const valid=!conflict && (qualities.some(q=>q.strong)&&groups.length>=2 || qualities.filter(q=>q.medium).length>=3 || persistent&&groups.length>=2&&hard)
 const sourceTypes=new Set(evidence.map(e=>evidenceQuality(e,canonicalType).type))
 const crossSourceTypeBonus=groups.length>=2?Math.min(10,(sourceTypes.size-1)*5):0
 return {valid,observed:groups.length>=2||persistent,persistent,aiConsensus,conflict,hard,
 sourceReliability:Math.round(Math.min(20,qualities.reduce((sum,q)=>sum+q.weight*10,0))),
 independence:Math.min(20,groups.length*5),evidenceStrength:qualities.some(q=>q.strong)?15:qualities.some(q=>q.medium)?8:2,
 crossSourceTypeBonus,persistence:persistent?15:0,
 manualCount:manual.length,automatedCount:evidence.length-manual.length}
}
