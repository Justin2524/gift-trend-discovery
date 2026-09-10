import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import type { State } from './schema'
export const DATA_ROOT=path.resolve(process.env.GTD_DATA_DIR || path.join(os.homedir(),'.local','share','gift-trend-discovery'))
export const REPO_ROOT=path.resolve(__dirname,'..')
export function emptyState():State { return {schemaVersion:1,lastSuccessfulRunAt:null,nextDueAt:null,lastAttemptAt:null,latestRunId:null,evidence:[],cache:{},sourceState:{},successfulRuns:[]} }
export function atomicJson(file:string,value:any) {
 fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700})
 const tmp=file+'.'+process.pid+'.tmp'
 fs.writeFileSync(tmp,JSON.stringify(value,null,2)+'\n',{mode:0o600})
 fs.renameSync(tmp,file)
}
export function loadState(root=DATA_ROOT):State {
 const file=path.join(root,'state.json')
 if(!fs.existsSync(file)) return emptyState()
 if(fs.statSync(file).size>12*1024*1024) throw new Error('State too large')
 const value=JSON.parse(fs.readFileSync(file,'utf8'))
 if(value.schemaVersion!==1 || !Array.isArray(value.evidence) || !Array.isArray(value.successfulRuns) || !value.cache || !value.sourceState || value.evidence.length>2000) throw new Error('Invalid state')
 return value
}
export function acquireLock(root=DATA_ROOT) {
 fs.mkdirSync(root,{recursive:true,mode:0o700})
 const file=path.join(root,'run.lock')
 try { const fd=fs.openSync(file,'wx',0o600); fs.writeFileSync(fd,String(process.pid)); fs.closeSync(fd) }
 catch(e:any) {
   if(e.code!=='EEXIST') throw e
   const pid=Number(fs.readFileSync(file,'utf8'))
   if(!Number.isInteger(pid)||pid<1) throw new Error('Invalid lock; manual repair required')
   try { process.kill(pid,0); return null } catch(err:any) { if(err.code!=='ESRCH') return null }
   throw new Error('Stale lock; inspect run.lock and remove only after confirming no process is running')
 }
 return ()=>fs.unlinkSync(file)
}
