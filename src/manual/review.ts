import fs from 'node:fs'
import path from 'node:path'
import { aggregate } from '../trend/aggregate'
import { renderReport } from '../review/render-report'
import { loadState, atomicJson, DATA_ROOT, acquireLock } from '../local-store'
import { loadManual } from './store'
import { toTrendEvidence } from './to-evidence'
import { cycleForEvidence } from './cycles'
export function combinedReview(automated:any,manual:ReturnType<typeof loadManual>,now:string) {
 const evidence=[...automated.evidence,...manual.evidence.map(toTrendEvidence)]
 const candidates=aggregate(evidence,now,automated.successfulRuns)
 const summary={runId:now,status:manual.synthetic?'syntheticManualReview':'manualReview',synthetic:manual.synthetic,
 evidenceCount:manual.evidence.length,automatedEvidenceCount:automated.evidence.length,normalizedConcepts:candidates.map(c=>c.id),
 existingCatalogMatches:candidates.filter(c=>c.catalogMatch==='existing').length,newCatalogCandidates:candidates.filter(c=>c.reviewStatus==='catalogCandidate').length,
 manualCycle:cycleForEvidence(manual.evidence,now,manual.cycles),networkRequests:0,automatedClockUpdated:false}
 return {summary,candidates,evidence}
}
export function manualReview(root=DATA_ROOT,synthetic=false,now=new Date().toISOString()) {
 const unlock=acquireLock(root)
 if(!unlock) throw new Error('Evidence pipeline already running')
 try {
 const result=combinedReview(loadState(root),loadManual(root,synthetic),now)
 const dir=path.join(root,'manual','reviews',now.replace(/[:.]/g,'-'))
 atomicJson(path.join(dir,'summary.json'),result.summary)
 atomicJson(path.join(dir,'candidates.json'),result.candidates)
 fs.writeFileSync(path.join(dir,'report.md'),renderReport(result.summary,result.candidates,result.evidence),{mode:0o600})
 return {...result.summary,reportPath:path.join(dir,'report.md'),candidates:result.candidates.map(c=>({id:c.id,status:c.reviewStatus,catalogMatch:c.catalogMatch,independentSources:c.independentSourceCount,confidence:c.confidence,confidenceBreakdown:c.confidenceBreakdown}))}
 } finally {unlock()}
}
