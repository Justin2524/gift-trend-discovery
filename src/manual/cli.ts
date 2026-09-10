import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { manualProviders } from './providers'
import { manualAIPrompts } from './manual-ai-prompts'
import { validateManual } from './validation'
import { loadManual, saveManualBatch, readImport, exportManual, manualRoot, setCycle } from './store'
import { manualReview } from './review'
import { cycleForEvidence } from './cycles'
import { dedupe } from '../catalog/semantic-dedupe'
import { definitions } from '../catalog/canonicalize'
import type { ManualInput } from './schema'
async function add(root:string,synthetic:boolean) {
 if(!stdin.isTTY) throw new Error('Interactive add requires a terminal; use manual:import for JSON')
 const rl=createInterface({input:stdin,output:stdout})
 try {
 console.log(manualProviders.map(p=>`${p.id}: ${p.sourceType}`).join('\n'))
 const sourceType=await rl.question('source type: ')
 const provider=await rl.question('platform / provider ID: ')
 const observedAt=(await rl.question('date (YYYY-MM-DD; blank = today): ')) || new Date().toISOString().slice(0,10)
 console.log(manualAIPrompts.map(p=>p.id).join(', '))
 const queryTemplateId=await rl.question('query template ID (AI required; otherwise blank): ')
 const sourceLabel=await rl.question('source title / short label: ')
 const sourceUrl=await rl.question('public provenance URL (not fetched; AI/observation may leave blank): ')
 const publisher=await rl.question('publisher / institution (article/ranking required): ')
 const publishedAt=await rl.question('publication date (article/ranking required): ')
 const rawGiftLabel=await rl.question('one gift type: ')
 const trendDirection=(await rl.question('trend direction: rising / stable / falling / unknown: '))||'unknown'
 const trendNature=(await rl.question('trend lifetime: evergreen / seasonal / fad / unknown (optional): '))||'unknown'
 const priceBand=await rl.question('price range, e.g. 100-300 (optional): ')
 const occasion=await rl.question('occasion IDs, comma-separated (birthday, qixi, graduation, general...): ')
 const interests=await rl.question('interest tag IDs, comma-separated (optional): ')
 const notes=await rl.question('short Owner summary, maximum 180 characters (optional; no quotes/PII): ')
 const claimType=(await rl.question('claim: trend / ranking / growth / recommendation / communitySignal: '))||'trend'
 const sourceBasis=await rl.question('basis: officialSalesRanking / officialQuantifiedData / majorMedia / industryResearch / publicArticle / personalBlog / unknown: ')
 const rank=sourceType==='publicRanking'?await rl.question('ranked position (integer): '):''
 const period=sourceType==='searchTrend'?await rl.question('observed window: 14d / 30d / 90d: '):''
 const record:any={provider,sourceType,sourceLabel,observedAt,region:'CN',rawGiftLabel,trendDirection,trendNature,claimType}
 for(const [key,value] of Object.entries({queryTemplateId,sourceUrl,publisher,publishedAt,priceBand,notes,sourceBasis,period})) if(value) record[key]=value
 if(occasion) record.occasion=occasion.split(',').map(s=>s.trim())
 if(interests) record.interests=interests.split(',').map(s=>s.trim())
 if(rank) record.rank=Number(rank)
 if(sourceBasis==='officialQuantifiedData') {
   const metric=await rl.question('metric: sales / orders / transactions / demand: ')
   const changePercent=Number(await rl.question('exact observed change percent (do not guess): '))
   const metricPeriod=await rl.question('metric period: 14d / 30d / 90d / yearOnYear / monthOnMonth: ')
   record.quantitative={metric,changePercent,period:metricPeriod}
 }
 const checked=validateManual(record,new Date().toISOString(),synthetic)
 const match=dedupe(definitions().find(d=>d.id===checked.normalizedGiftType)!)
 console.log(JSON.stringify({evidence:checked,catalog:match},null,2))
 if((await rl.question('Save this structured evidence? type yes: ')).trim()!=='yes') {console.log('cancelled; nothing saved');return}
 console.log(JSON.stringify(saveManualBatch({schemaVersion:'gift-trend-discovery.manual-intelligence.v1',synthetic,evidence:[record]},new Date().toISOString(),root,synthetic),null,2))
 } finally {rl.close()}
}
export async function manualMain(command:string,args:string[]) {
 const synthetic=args.includes('--synthetic'), rest=args.filter(a=>a!=='--synthetic'),root=manualRoot(synthetic)
 if(args.filter(a=>a==='--synthetic').length>1 || rest.some(a=>a.startsWith('--'))) throw new Error('Unsupported manual flag')
 if(command==='prompts') {if(rest.length)throw new Error('Unexpected arguments');console.log(JSON.stringify(manualAIPrompts,null,2));return}
 if(command==='add') {if(rest.length)throw new Error('Unexpected arguments');return add(root,synthetic)}
 if(command==='import') {
   if(rest.length!==1) throw new Error('Provide one local JSON path')
   console.log(JSON.stringify(saveManualBatch(readImport(rest[0]),new Date().toISOString(),root,synthetic),null,2));return
 }
 if(command==='cycle') {
   if(rest.length===0) {const state=loadManual(root,synthetic);console.log(JSON.stringify(cycleForEvidence(state.evidence,new Date().toISOString(),state.cycles),null,2));return}
   if(rest.length!==2) throw new Error('Use cycle [taobaoAI|xiaohongshuAI|rankingReview pending|completed|skipped]')
   console.log(JSON.stringify(setCycle(rest[0] as any,rest[1] as any,new Date().toISOString(),root,synthetic),null,2));return
 }
 if(rest.length) throw new Error('Unexpected arguments')
 if(command==='list') {console.log(JSON.stringify(loadManual(root,synthetic).evidence,null,2));return}
 if(command==='review') {console.log(JSON.stringify(manualReview(root,synthetic),null,2));return}
 if(command==='export') {console.log(exportManual(root,synthetic));return}
 throw new Error('Use manual:add|import|list|review|export|prompts|cycle')
}
