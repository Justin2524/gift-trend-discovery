import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { DATA_ROOT, REPO_ROOT } from '../local-store'
export const LABEL='org.gifttrenddiscovery.scheduler'
export const PLIST=path.join(os.homedir(),'Library','LaunchAgents',LABEL+'.plist')
const xml=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')
export function launchAgent(node:string,repo:string,root:string) {
 for(const p of [node,repo,root]) if(!path.isAbsolute(p) || /(?:^|\/)(?:tmp|private\/tmp)(?:\/|$)/.test(p)) throw new Error('Scheduler requires persistent absolute paths')
 return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${LABEL}</string>
<key>ProgramArguments</key><array><string>${xml(node)}</string><string>${xml(path.join(repo,'bin/cli.cjs'))}</string><string>scheduled</string></array>
<key>EnvironmentVariables</key><dict><key>GTD_DATA_DIR</key><string>${xml(root)}</string></dict>
<key>WorkingDirectory</key><string>${xml(repo)}</string>
<key>StartCalendarInterval</key><dict><key>Hour</key><integer>9</integer><key>Minute</key><integer>0</integer></dict>
<key>RunAtLoad</key><true/>
<key>ProcessType</key><string>Background</string>
<key>StandardOutPath</key><string>${xml(path.join(root,'logs','scheduler.log'))}</string>
<key>StandardErrorPath</key><string>${xml(path.join(root,'logs','scheduler-error.log'))}</string>
</dict></plist>
`
}
export function schedule(action:string) {
 if(process.platform!=='darwin' || !process.getuid || process.getuid()===0) throw new Error('User-level macOS only')
 const target='gui/'+process.getuid(),job=target+'/'+LABEL
 const call=(...args:string[])=>spawnSync('/bin/launchctl',args,{encoding:'utf8'})
 if(action==='status') return {label:LABEL,plist:PLIST,enabled:call('print',job).status===0}
 if(action==='disable') {
   if(call('disable',job).status!==0) throw new Error('Persistent disable failed')
   const r=call('bootout',job)
   if(call('print',job).status===0) throw new Error('Job remains loaded after disable')
   return {label:LABEL,enabled:call('print',job).status===0,persistentlyDisabled:true,bootoutStatus:r.status}
 }
 if(action!=='enable') throw new Error('Unknown schedule action')
 if(call('enable',job).status!==0) throw new Error('Enable override failed')
 if(call('print',job).status===0) return {label:LABEL,enabled:true,alreadyLoaded:true}
 const stableNode=process.execPath
 if(!fs.existsSync(stableNode)) throw new Error('Node executable unavailable')
 const node=fs.realpathSync(stableNode),repo=fs.realpathSync(REPO_ROOT)
 launchAgent(node,repo,DATA_ROOT) // Validate real paths too, and use the current Node executable in plist.
 if(!fs.existsSync(path.join(repo,'dist','cli.js'))) throw new Error('Run npm run build before enabling the scheduler')
 fs.mkdirSync(path.dirname(PLIST),{recursive:true,mode:0o700})
 fs.mkdirSync(path.join(DATA_ROOT,'logs'),{recursive:true,mode:0o700})
 fs.writeFileSync(PLIST,launchAgent(stableNode,repo,DATA_ROOT),{mode:0o600})
 const lint=spawnSync('/usr/bin/plutil',['-lint',PLIST],{encoding:'utf8'})
 if(lint.status!==0) throw new Error('Invalid plist')
 if(call('bootstrap',target,PLIST).status!==0 || call('print',job).status!==0) throw new Error('LaunchAgent not loaded')
 return {label:LABEL,enabled:true,plist:PLIST,node:stableNode,repo,cadenceDays:14,check:'09:00 local daily + RunAtLoad'}
}
