import fs from 'node:fs'
import path from 'node:path'
import { acquireLock, atomicJson, DATA_ROOT } from '../local-store'
import { validateManual, validateEnvelope, inputFromEvidence } from './validation'
import { manualCycle, cycleForEvidence } from './cycles'
import type { ManualStore, ManualEvidence, ManualCycleStatus } from './schema'
export function manualRoot(synthetic=false) {return synthetic?path.join(DATA_ROOT,'manual','synthetic-workspace'):DATA_ROOT}
export function loadManual(root=DATA_ROOT,synthetic=false):ManualStore {
 const file=path.join(root,'manual','state.json')
 if(!fs.existsSync(file)) return {schemaVersion:1,synthetic,evidence:[],cycles:[]}
 if(fs.statSync(file).size>4*1024*1024) throw new Error('Manual state exceeds limit')
 const value=JSON.parse(fs.readFileSync(file,'utf8'))
 if(value.schemaVersion!==1||value.synthetic!==synthetic||!Array.isArray(value.evidence)||value.evidence.length>2000||!Array.isArray(value.cycles)||value.cycles.length>300) throw new Error('Invalid manual state')
 // Revalidate local data before list, export or aggregation; no trusted bypass for saved fields.
 const now=new Date().toISOString()
 const evidence=value.evidence.map((e:any)=>{
   const normalized=validateManual(inputFromEvidence(e),now,synthetic)
   if(e.id!==normalized.id || e.normalizedGiftType!==normalized.normalizedGiftType || e.synthetic!==synthetic) throw new Error('Manual evidence identity mismatch')
   return normalized
 })
 const cycles=value.cycles.map((c:any)=>{
   const expected=manualCycle(c.startAt)
   if(c.cycleId!==expected.cycleId||c.startAt!==expected.startAt||c.endAt!==expected.endAt||!['taobaoAI','xiaohongshuAI','rankingReview'].every(k=>['pending','completed','skipped'].includes(c[k]))) throw new Error('Invalid manual cycle')
   return {...expected,taobaoAI:c.taobaoAI,xiaohongshuAI:c.xiaohongshuAI,rankingReview:c.rankingReview}
 })
 return {schemaVersion:1,synthetic,evidence,cycles}
}
export function saveManualBatch(envelope:unknown,now=new Date().toISOString(),root=DATA_ROOT,synthetic=false) {
 // All records validated before any directory/file mutation.
 const incoming=validateEnvelope(envelope,now,synthetic)
 const unlock=acquireLock(root)
 if(!unlock) throw new Error('Evidence pipeline already running')
 try {
   const state=loadManual(root,synthetic), existing=new Set(state.evidence.map(e=>e.id))
   let duplicates=0
   const added:ManualEvidence[]=[]
   for(const evidence of incoming) {
     if(existing.has(evidence.id)) {duplicates++;continue}
     existing.add(evidence.id);added.push(evidence)
   }
   if(state.evidence.length+added.length>2000) throw new Error('Manual evidence capacity reached; archive explicitly before adding')
   if(added.length) {
     state.evidence.push(...added)
     atomicJson(path.join(root,'manual','state.json'),state)
   }
   return {added:added.length,rejectedDuplicates:duplicates,total:state.evidence.length,evidence:added}
 } finally {unlock()}
}
export function readImport(file:string) {
 const fd=fs.openSync(file,'r')
 try {
   const stat=fs.fstatSync(fd)
   if(!stat.isFile()||stat.size>256*1024) throw new Error('Import must be a local JSON file up to 256 KiB')
   const bytes=Buffer.alloc(256*1024+1),count=fs.readSync(fd,bytes,0,bytes.length,0)
   if(count>256*1024) throw new Error('Import exceeds limit')
   return JSON.parse(bytes.subarray(0,count).toString('utf8'))
 } finally {fs.closeSync(fd)}
}
export function exportManual(root=DATA_ROOT,synthetic=false) {
 const state=loadManual(root,synthetic),file=path.join(root,'manual','manual-intelligence-summary.json')
 atomicJson(file,{schemaVersion:'gift-trend-discovery.manual-intelligence.v1',synthetic,evidence:state.evidence.map(inputFromEvidence)})
 return file
}
export function setCycle(slot:'taobaoAI'|'xiaohongshuAI'|'rankingReview',status:'pending'|'completed'|'skipped',at:string,root=DATA_ROOT,synthetic=false) {
 if(!['taobaoAI','xiaohongshuAI','rankingReview'].includes(slot)||!['pending','completed','skipped'].includes(status)) throw new Error('Invalid cycle action')
 const unlock=acquireLock(root)
 if(!unlock) throw new Error('Evidence pipeline already running')
 try {
 const state=loadManual(root,synthetic),cycle=cycleForEvidence(state.evidence,at,state.cycles)
 cycle[slot]=status
 state.cycles=state.cycles.filter(c=>c.cycleId!==cycle.cycleId).concat(cycle).slice(-300)
 atomicJson(path.join(root,'manual','state.json'),state);return cycle
 } finally {unlock()}
}
