import { loadManual } from './manual/store'
import { toTrendEvidence } from './manual/to-evidence'
import { cycleForEvidence } from './manual/cycles'
import fs from 'node:fs'
import path from 'node:path'
import type { SourcePolicy, State } from './schema'
import { sources } from './config/sources'
import { DAY, policyReason, validateRegistry } from './config/policy'
import { PublicFetcher } from './fetch/fetch-public-page'
import { extractPage } from './extract/extract-signals'
import { aggregate } from './trend/aggregate'
import { renderReport } from './review/render-report'
import { existingCatalogIndex } from './catalog/existing-catalog-index'
import { dueCheck, markSuccess } from './scheduler/due-check'
import { acquireLock, atomicJson, DATA_ROOT, loadState } from './local-store'
export async function collect(state: State, registry: SourcePolicy[], now:string, fetchFn:typeof fetch=fetch) {
 validateRegistry(registry)
 const metrics={domainsConsidered:registry.length,domainsEnabled:registry.filter(s=>!policyReason(s)).length,requestsMade:0,requestsSkipped:0,robotsBlocks:0,http403:0,http429:0,pagesParsed:0}
 const events: any[]=[]
 let usablePages=0
 for(const source of registry) {
   const disabled=policyReason(source)
   if(disabled) { metrics.requestsSkipped++; events.push({domain:source.domain,reason:disabled});continue }
   const client=new PublicFetcher(source,state,fetchFn)
   const queue=[...source.seeds], visited=new Set<string>()
   while(queue.length && visited.size<source.maxRequestsPerRun) {
     const url=queue.shift()!
     if(visited.has(url)) continue
     visited.add(url)
     const page=await client.page(url)
     if(!page) continue
     if(page.cached) {
       // Cache reuse retains facts, dates and original runIds. It is not new evidence.
       const ids=state.cache[url]?.evidenceIds || []
       if(state.evidence.some(e=>ids.includes(e.id) && e.publishedAt && Date.parse(now)-Date.parse(e.publishedAt)<=90*DAY && e.signals.some(s=>s.giftContext))) usablePages++
       continue
     }
     let result: ReturnType<typeof extractPage>
     try { result=extractPage(page.body,url,source,now,now) }
     catch { events.push({domain:source.domain,reason:'parserError'}); continue }
     client.metrics.pagesParsed++
     if(result.evidence) {
       const previous=state.evidence.find(e=>e.id===result.evidence!.id)
       if(!previous) state.evidence.push(result.evidence)
       if(result.evidence.publishedAt && Date.parse(now)-Date.parse(result.evidence.publishedAt)<=90*DAY && result.evidence.signals.some(s=>s.giftContext)) usablePages++
     }
     state.cache[url]={etag:page.etag,lastModified:page.lastModified,evidenceIds:result.evidence?[result.evidence.id]:[],checkedAt:now}
     if(result.reason) events.push({domain:source.domain,reason:result.reason})
     for(const link of result.links) if(!visited.has(link) && queue.length<30) queue.push(link)
   }
   for(const key of Object.keys(client.metrics)) metrics[key]+=client.metrics[key]
   events.push(...client.events)
 }
 state.evidence=state.evidence.filter(e=>Date.parse(now)-Date.parse(e.fetchedAt)<=180*DAY).slice(-2000)
 const ids=new Set(state.evidence.map(e=>e.id))
 // Bound metadata and remove orphaned validators so later runs can refetch facts.
 state.cache=Object.fromEntries(Object.entries(state.cache).filter(([,v]:any)=>v.evidenceIds.length===0 || v.evidenceIds.some(id=>ids.has(id))).slice(-1000))
 const successfulRun=usablePages>=1
 const proposedRuns=successfulRun?[...state.successfulRuns,now].slice(-26):state.successfulRuns
 const candidates=aggregate(state.evidence,now,proposedRuns)
 const summary={runId:now,status:successfulRun?(events.some(e=>e.reason.startsWith('sourceBlocked')||e.reason.startsWith('httpError'))?'partial':'successful'):'insufficientSafeData',successfulRun,
 qualityRule:'At least one approved A/B article with explicit gift context, a gift-type signal and a publication date within 90 days; partial source failures isolated. Zero enabled sources never succeeds.',
 ...metrics,usablePages,candidatesDiscovered:candidates.filter(c=>c.reviewStatus==='discovered').length,candidatesObserved:candidates.filter(c=>c.reviewStatus==='observed').length,
 candidatesValidated:candidates.filter(c=>['validated','catalogCandidate'].includes(c.reviewStatus)).length,catalogCandidates:candidates.filter(c=>c.reviewStatus==='catalogCandidate').length,
 existingCatalogTrendMatches:candidates.filter(c=>c.catalogMatch==='existing').length,rejectedDuplicates:candidates.filter(c=>c.rejectionReason?.startsWith('duplicate')).length,
 rejectedWeakSignals:candidates.filter(c=>c.reviewStatus==='rejected' && !c.rejectionReason?.startsWith('duplicate')).length,
 privacy:{personalDataStored:0,commentsStored:0,loginSessionsUsed:0,captchaBypass:0,proxyUsage:0,rawHtmlPersisted:0},events}
 if(successfulRun) {markSuccess(state,now);state.successfulRuns=proposedRuns}
 return {summary,candidates,evidence:state.evidence}
}
export async function run(dry=false,root=DATA_ROOT) {
 existingCatalogIndex() // Validate the optional local catalog before running.
 const state=loadState(root), now=new Date().toISOString()
 const due=dueCheck(state,now)
 if(dry) return {dryRun:true,due,nextDueAt:state.nextDueAt,networkRequests:0,writes:0,sources:sources.map(s=>({domain:s.domain,reason:policyReason(s)}))}
 const unlock=acquireLock(root)
 if(!unlock) return {status:'already running'}
 try {
   // Re-read under lock, then persist attempt before networking (crash-safe no retry storm).
   const current=loadState(root), disposition=dueCheck(current,now)
   if(disposition!=='due') return {status:disposition,nextDueAt:current.nextDueAt}
   current.lastAttemptAt=now
   atomicJson(path.join(root,'state.json'),current)
   const automated=await collect(current,sources,now)
   const manual=loadManual(root)
   const combinedEvidence=[...automated.evidence,...manual.evidence.map(toTrendEvidence)]
   const result={...automated,evidence:combinedEvidence,candidates:aggregate(combinedEvidence,now,current.successfulRuns),
     summary:{...automated.summary,manualCycle:cycleForEvidence(manual.evidence,now,manual.cycles),manualEvidenceCount:manual.evidence.length}}
   Object.assign(result.summary,{candidatesDiscovered:result.candidates.filter(c=>c.reviewStatus==='discovered').length,candidatesObserved:result.candidates.filter(c=>c.reviewStatus==='observed').length,candidatesValidated:result.candidates.filter(c=>['validated','catalogCandidate'].includes(c.reviewStatus)).length,catalogCandidates:result.candidates.filter(c=>c.reviewStatus==='catalogCandidate').length,existingCatalogTrendMatches:result.candidates.filter(c=>c.catalogMatch==='existing').length})
   // Manual evidence is reported, but never persisted into automated state or used to advance its clock.
   const runId=now.replace(/[:.]/g,'-'), directory=path.join(root,'runs',runId)
   atomicJson(path.join(directory,'summary.json'),result.summary)
   atomicJson(path.join(directory,'candidates.json'),result.candidates)
   atomicJson(path.join(directory,'evidence.json'),result.evidence)
   fs.writeFileSync(path.join(directory,'report.md'),renderReport(result.summary,result.candidates,result.evidence),{mode:0o600})
   current.latestRunId=runId
   atomicJson(path.join(root,'state.json'),current)
   return {...result.summary,reportPath:path.join(directory,'report.md'),lastSuccessfulRunAt:current.lastSuccessfulRunAt,nextDueAt:current.nextDueAt}
 } finally {unlock()}
}
