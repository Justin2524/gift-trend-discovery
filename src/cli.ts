import { manualMain } from './manual/cli'
import { PublicFetcher } from './fetch/fetch-public-page'
import fs from 'node:fs'
import path from 'node:path'
import { sources } from './config/sources'
import { policyReason, validateRegistry } from './config/policy'
import { run } from './run'
import { DATA_ROOT, loadState, acquireLock, atomicJson } from './local-store'
import { schedule } from './scheduler/launch-agent'
import { renderReport } from './review/render-report'
export async function main(args=process.argv.slice(2)) {
 const [command,...flags]=args
 if(!command || command==='--help' || command==='help') {console.log('Gift Trend Discovery: manual:add|import|list|review|export|prompts|cycle; run|scheduled|check-sources [--dry-run]; report; schedule:enable|disable|status. See README.md.');return}
 if(command?.startsWith('manual:')) return manualMain(command.slice(7),flags)
 if(flags.length && !['run','scheduled','check-sources'].includes(command)) throw new Error('This command does not support dry-run')
 if(flags.some(f=>f!=='--dry-run')) throw new Error('Unknown flag')
 if(command==='run'||command==='scheduled') {
   const result=await run(flags.includes('--dry-run'))
   console.log(JSON.stringify(result,null,2))
   if('successfulRun' in result && result.successfulRun===false) process.exitCode=2
   return
 }
 if(command==='check-sources') {
   validateRegistry(sources)
   // Disabled sources cause zero network traffic, including during policy checks.
   const unlock=flags.includes('--dry-run') ? null : acquireLock()
   if(!flags.includes('--dry-run') && !unlock) throw new Error('Run already active')
   let state: ReturnType<typeof loadState>
   try {
     state=loadState()
     if(!flags.includes('--dry-run')) {
       for(const source of sources.filter(s=>!policyReason(s))) await new PublicFetcher(source,state).checkRobots()
       if(sources.some(s=>!policyReason(s))) atomicJson(path.join(DATA_ROOT,'state.json'),state)
     }
   } finally {unlock?.()}
   console.log(JSON.stringify(sources.map(s=>({...s,policyDecision:policyReason(s)||'approved; robots checked before each due fetch',runtimeRobots:state.sourceState[s.domain]?.robotsAt||null})),null,2))
   return
 }
 if(command==='report') {
   const state=loadState()
   if(!state.latestRunId || !/^[0-9TZ-]+$/.test(state.latestRunId)) throw new Error('No valid latest run')
   const dir=path.join(DATA_ROOT,'runs',state.latestRunId),read=(name:string)=>JSON.parse(fs.readFileSync(path.join(dir,name+'.json'),'utf8'))
   const report=renderReport(read('summary'),read('candidates'),read('evidence'))
   fs.writeFileSync(path.join(dir,'report.md'),report,{mode:0o600})
   console.log(path.join(dir,'report.md'));return
 }
 if(command?.startsWith('schedule:')) {console.log(JSON.stringify(schedule(command.slice(9)),null,2));return}
 throw new Error('Use check-sources, run, report, scheduled, schedule:enable|disable|status')
}
