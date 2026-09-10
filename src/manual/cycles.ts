import { DAY } from '../config/policy'
import type { ManualCycleStatus, ManualEvidence } from './schema'
// Manual cycles are stable calendar buckets, independent of successful automated acquisitions.
export const MANUAL_ANCHOR = '2026-09-07T00:00:00.000Z'
export function manualCycle(at:string):ManualCycleStatus {
 const time=Date.parse(at)
 if(!Number.isFinite(time)) throw new Error('Invalid cycle date')
 const start=Date.parse(MANUAL_ANCHOR)+Math.floor((time-Date.parse(MANUAL_ANCHOR))/(14*DAY))*14*DAY
 const startAt=new Date(start).toISOString()
 return {cycleId:startAt.slice(0,10),startAt,endAt:new Date(start+14*DAY).toISOString(),taobaoAI:'pending',xiaohongshuAI:'pending',rankingReview:'pending'}
}
export function cycleForEvidence(evidence:ManualEvidence[],at:string,overrides:ManualCycleStatus[]=[]):ManualCycleStatus {
 const cycle=manualCycle(at), current=evidence.filter(e=>e.cycleId===cycle.cycleId)
 const saved=overrides.find(c=>c.cycleId===cycle.cycleId)
 return {...cycle,...saved,
 taobaoAI:saved?.taobaoAI || (current.some(e=>e.provider==='taobao-ai')?'completed':'pending'),
 xiaohongshuAI:saved?.xiaohongshuAI || (current.some(e=>e.provider==='xiaohongshu-ai')?'completed':'pending'),
 rankingReview:saved?.rankingReview || (current.some(e=>e.sourceType==='publicRanking')?'completed':'pending')}
}
