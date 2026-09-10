// Controlled offline demo. No platform data or existing user workspace is read.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'gift-trend-example-'))
const project=path.resolve(__dirname,'..')
const env={...process.env,GTD_DATA_DIR:root,GTD_CATALOG_FILE:path.join(project,'examples/catalog.synthetic.json')}
const run=(...args)=>{
 const r=spawnSync(process.execPath,[path.join(project,'bin/cli.cjs'),...args],{cwd:project,env,encoding:'utf8'})
 if(r.status!==0) throw new Error('Synthetic CLI step failed: '+args[0])
 return r.stdout.trim()
}
try {
 const input=JSON.parse(fs.readFileSync(path.join(project,'examples/sample-input.json'),'utf8'))
 // Shift observation/publication dates together so this demo remains recent on later runs.
 const today=new Date().toISOString().slice(0,10)
 for(const row of input.evidence){row.observedAt=today;if(row.publishedAt)row.publishedAt=today}
 const file=path.join(root,'input.json');fs.writeFileSync(file,JSON.stringify(input))
 const imported=JSON.parse(run('manual:import',file,'--synthetic'))
 const listed=JSON.parse(run('manual:list','--synthetic'))
 const reviewed=JSON.parse(run('manual:review','--synthetic'))
 const exported=run('manual:export','--synthetic')
 if(!fs.existsSync(exported)||listed.length!==7||imported.added!==7||imported.rejectedDuplicates!==3||reviewed.newCatalogCandidates!==1) throw Error('Unexpected synthetic result')
 console.log(JSON.stringify({synthetic:true,notice:'This example does not represent real-world platform trend data.',inputs:input.evidence.length,evidenceCount:listed.length,rejectedDuplicates:imported.rejectedDuplicates,existingCatalogMatches:reviewed.existingCatalogMatches,newCatalogCandidates:reviewed.newCatalogCandidates,candidates:reviewed.candidates.map(c=>({id:c.id,status:c.status,catalogMatch:c.catalogMatch,independentSources:c.independentSources,confidence:c.confidence})),networkRequests:reviewed.networkRequests,automatedClockUpdated:reviewed.automatedClockUpdated},null,2))
}finally{fs.rmSync(root,{recursive:true,force:true})}
