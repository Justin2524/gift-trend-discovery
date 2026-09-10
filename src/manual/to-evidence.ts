import { createHash } from 'node:crypto'
import type { TrendEvidence } from '../schema'
import type { ManualEvidence } from './schema'
export function toTrendEvidence(e:ManualEvidence):TrendEvidence {
 const q=e.quantitative
 const statistics=q?createHash('sha256').update(JSON.stringify([[e.normalizedGiftType,q.metric,q.changePercent,q.period]])).digest('hex').slice(0,24):null
 return {id:e.id,sourceUrl:e.sourceUrl||'',domain:e.sourceUrl?new URL(e.sourceUrl).hostname:'',publisher:e.publisher||'',
 publishedAt:e.publishedAt||e.observedAt,fetchedAt:e.observedAt,pageTitle:e.sourceLabel,
 sourceRiskLevel:'C',extractedGiftTerms:[e.normalizedGiftType],signals:[{canonicalType:e.normalizedGiftType,growth:q?.changePercent??null,metric:q?.metric??null,period:q?.period??e.period??null,
 giftContext:true,seasonal:e.trendNature==='seasonal'||(e.occasion?.some(o=>['qixi','springFestival','mothersDay','fathersDay','teachersDay','graduation','holiday'].includes(o))??false),shortLived:e.trendNature==='fad'}],
 originPublisher:null,reportName:e.reportName||null,originUrl:e.originUrl||null,statisticsFingerprint:statistics,runIds:[],
 intelligence:{provider:e.provider,acquisitionMode:'manual',sourceType:e.sourceType,sourceFamily:e.sourceFamily,sourceReliability:e.sourceReliability,evidenceStrength:e.evidenceStrength,requiresCorroboration:true,observedAt:e.observedAt,cycleId:e.cycleId,trendDirection:e.trendDirection,synthetic:e.synthetic}}
}
