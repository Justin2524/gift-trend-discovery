require('./register.cjs')
process.env.GTD_CATALOG_FILE=require('node:path').resolve(__dirname,'../examples/catalog.synthetic.json')
const test=require('node:test'), assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {validateManual,validateEnvelope,manualUrl,inputFromEvidence}=require('../src/manual/validation.ts')
const {manualAIPrompts}=require('../src/manual/manual-ai-prompts.ts')
const {manualProviders}=require('../src/manual/providers.ts')
const {saveManualBatch,loadManual,exportManual,readImport,setCycle}=require('../src/manual/store.ts')
const {manualReview,combinedReview}=require('../src/manual/review.ts')
const {manualCycle,cycleForEvidence}=require('../src/manual/cycles.ts')
const {toTrendEvidence}=require('../src/manual/to-evidence.ts')
const {aggregate,independentCount}=require('../src/trend/aggregate.ts')
const {renderReport}=require('../src/review/render-report.ts')
const {emptyState,atomicJson}=require('../src/local-store.ts')
const {collect}=require('../src/run.ts')
const {sources}=require('../src/config/sources.ts')
const now='2026-09-08T12:00:00.000Z'
const ai=(patch={})=>({provider:'taobao-ai',sourceType:'platformAI',sourceLabel:'Synthetic AI classification',observedAt:'2026-09-08',region:'CN',queryTemplateId:'general.v1',claimType:'trend',rawGiftLabel:'collectible cards',trendDirection:'rising',...patch})
const ranking=(patch={})=>({provider:'public-ranking-manual',sourceType:'publicRanking',sourceLabel:'Synthetic sales ranking',sourceUrl:'https://rankings.example.org/list',publisher:'Synthetic Institution',publishedAt:'2026-09-08',observedAt:'2026-09-08',region:'CN',claimType:'ranking',rawGiftLabel:'收藏卡牌',trendDirection:'rising',sourceBasis:'officialSalesRanking',rank:1,...patch})
const community=(patch={})=>({provider:'tieba-manual',sourceType:'communityDiscussion',sourceLabel:'Synthetic community observation',sourceUrl:'https://tieba.baidu.com/p/12345',observedAt:'2026-09-08',region:'CN',claimType:'communitySignal',rawGiftLabel:'magnetic switch keyboard',trendDirection:'rising',...patch})
const evidence=rows=>rows.map(r=>toTrendEvidence(validateManual(r,now,true)))
const review=(rows,at=now)=>aggregate(evidence(rows),at,[])
const envelope=(rows,synthetic=true)=>({schemaVersion:'gift-trend-discovery.manual-intelligence.v1',synthetic,evidence:rows})
const temporary=()=>fs.mkdtempSync(path.join(os.tmpdir(),'manual-intelligence-test-'))
test('seven required providers plus generic providers are manual; eight deterministic v1 prompts',()=>{
 for(const id of ['taobao-ai','xiaohongshu-ai','wechat-public-article','public-ranking-manual','tieba-manual','bilibili-manual','baidu-index-manual'])assert.equal(manualProviders.find(p=>p.id===id).acquisitionMode,'manual')
 assert.equal(manualAIPrompts.length,8);assert.equal(new Set(manualAIPrompts.map(p=>p.id)).size,8)
 assert.ok(manualAIPrompts.every(p=>p.version==='v1'))
})
test('strict schema rejects unknown fields, full text, derived strength and malformed/future dates',()=>{
 for(const patch of [{fullResponse:'long answer'},{rawResponse:'answer'},{conversationTranscript:'answer'},{evidenceStrength:'strong'},{sourceReliability:1},{sourceType:'publicArticle'},{region:'US'},{observedAt:'2026-02-30'},{observedAt:'2027-01-01'},{queryTemplateId:'unknown'},{rank:0},{priceBand:'800-100'}])assert.throws(()=>validateManual(ai(patch),now,true))
 assert.throws(()=>validateEnvelope(envelope([ai()],true),now,false))
 assert.throws(()=>validateManual(JSON.parse('{"__proto__":{},"provider":"taobao-ai"}'),now))
})
test('PII, profiles, addresses, transcripts and oversized summaries rejected before writes',()=>{
 for(const notes of ['demo@example.org','13800138000','@synthetic_user','userId:123','profile/123','住址：某街道','上海市测试路12号301室','123 Example Street','12345678901234567X','x'.repeat(181)])assert.throws(()=>validateManual(ai({notes}),now),notes)
 for(const url of ['https://example.org/user/123','https://space.bilibili.com/123','https://example.org/a?token=secret','https://u:p@example.org/a','https://example.org/%40person','https://127.0.0.1/a','file:///etc/passwd'])assert.throws(()=>manualUrl(url),url)
 const root=path.join(temporary(),'not-created')
 try {assert.throws(()=>saveManualBatch(envelope([ai(),ai({notes:'demo@example.org'})]),now,root,true));assert.equal(fs.existsSync(root),false)}finally{fs.rmSync(path.dirname(root),{recursive:true,force:true})}
})
test('WeChat article provenance permits bounded public identifiers but rejects tracking and profiles',()=>{
 assert.equal(manualUrl('https://mp.weixin.qq.com/s/abc_DEF123'),'https://mp.weixin.qq.com/s/abc_DEF123')
 const url='https://mp.weixin.qq.com/s?__biz=MzABC123&mid=123&idx=1&sn='+'a'.repeat(32)
 assert.match(manualUrl(url),/mp.weixin.qq.com/)
 assert.throws(()=>manualUrl(url+'&scene=1'))
 assert.throws(()=>manualUrl('https://mp.weixin.qq.com/s?__biz=x&token=secret'))
})
test('brand and SKU labels normalize into shared concepts and fictional Catalog families',()=>{
 const cards=['collectible cards','trading cards'].map(rawGiftLabel=>validateManual(ai({rawGiftLabel}),now).normalizedGiftType)
 assert.deepEqual(cards,['collectible_cards','collectible_cards'])
 for(const rawGiftLabel of ['AirPods Pro','Bose QC Ultra','Sony WH-1000XM6','Sony noise cancelling headphones']) {
 const r=review([ai({rawGiftLabel})])[0];assert.equal(r.id,'noise_cancelling_headphones');assert.equal(r.catalogMatch,'existing')
 }
 for(const rawGiftLabel of ['Molly','Crybaby','Labubu'])assert.equal(validateManual(ai({rawGiftLabel}),now).normalizedGiftType,'blind_boxes')
 assert.equal(validateManual(ai({rawGiftLabel:'Jellycat'}),now).normalizedGiftType,'collectible_plush')
 assert.throws(()=>validateManual(ai({rawGiftLabel:'UnknownBrand SKU-9876'}),now))
})
test('same-platform prompts are one family; multi-platform AI only observed',()=>{
 const one=review([ai(),ai({queryTemplateId:'emerging-gifts.v1'})])[0]
 assert.equal(one.independentSourceCount,1);assert.equal(one.reviewStatus,'discovered')
 const two=review([ai(),ai({provider:'xiaohongshu-ai'})])[0]
 assert.equal(two.independentSourceCount,2);assert.equal(two.reviewStatus,'observed')
 assert.ok(two.confidence>one.confidence);assert.ok(two.why.some(w=>w.includes('Tier 3')))
})
test('AI + independent official ranking can validate, same underlying platform cannot',()=>{
 const valid=review([ai(),ranking()])[0];assert.equal(valid.reviewStatus,'catalogCandidate')
 const related=review([ai(),ranking({sourceUrl:'https://www.taobao.com/rankings'})])[0]
 assert.equal(related.independentSourceCount,1);assert.notEqual(related.reviewStatus,'catalogCandidate')
 const blog=review([ai(),ranking({sourceBasis:'personalBlog'})])[0];assert.equal(blog.reviewStatus,'observed')
 assert.ok(valid.confidence>blog.confidence)
})
test('strong requires explicit basis and underlying numbers/rank; AI/community cannot upgrade themselves',()=>{
 assert.throws(()=>validateManual(ranking({rank:undefined}),now))
 assert.throws(()=>validateManual(ranking({sourceBasis:'officialQuantifiedData'}),now))
 assert.throws(()=>validateManual(ai({sourceBasis:'majorMedia'}),now))
 assert.throws(()=>validateManual(community({sourceBasis:'officialSalesRanking'}),now))
 assert.equal(validateManual(community(),now).evidenceStrength,'weak')
 assert.equal(review([community()])[0].reviewStatus,'discovered')
})
test('three independent medium reports validate but three renamed URLs from same host do not',()=>{
 const records=['one','two','three'].map((h,i)=>ranking({sourceBasis:'majorMedia',publisher:'Synthetic '+h,sourceUrl:`https://${h}.example.org/list`}))
 assert.equal(review(records)[0].reviewStatus,'catalogCandidate')
 assert.notEqual(review(records.map((r,i)=>({...r,sourceUrl:`https://example.org/list/${i}`})))[0].reviewStatus,'catalogCandidate')
})
test('same platform after fourteen days increases persistence but AI-only never validates',()=>{
 const rows=[ai({observedAt:'2026-08-25'}),ai()]
 const r=review(rows)[0];assert.equal(r.reviewStatus,'observed');assert.equal(r.confidenceBreakdown.persistence,15)
 assert.equal(review([...rows,ai({provider:'xiaohongshu-ai'})])[0].reviewStatus,'observed')
 assert.equal(review([...rows,ranking({sourceBasis:'majorMedia'})])[0].reviewStatus,'catalogCandidate')
 // Adjacent cycle buckets alone are not fourteen days of persistence.
 assert.equal(review([ai({observedAt:'2026-09-06'}),ai()])[0].confidenceBreakdown.persistence,0)
})
test('stale articles do not become recent when manually observed; falling conflicts block validation',()=>{
 const old=ranking({publishedAt:'2025-01-01'})
 assert.notEqual(review([ai(),old])[0].reviewStatus,'catalogCandidate')
 const conflict=review([ai(),ranking({trendDirection:'falling'})])[0]
 assert.notEqual(conflict.reviewStatus,'catalogCandidate');assert.ok(conflict.why.some(w=>w.includes('conflicting')))
})
test('qualitative search trend preserves missing numbers rather than inventing growth',()=>{
 const record={provider:'baidu-index-manual',sourceType:'searchTrend',sourceLabel:'Synthetic search observation',observedAt:'2026-09-08',region:'CN',claimType:'trend',rawGiftLabel:'收藏卡牌',trendDirection:'rising',period:'90d'}
 const e=toTrendEvidence(validateManual(record,now));assert.equal(e.signals[0].growth,null);assert.equal(e.signals[0].metric,null)
 assert.equal(review([record])[0].trendType,'rising')
})
test('shared automated/manual pipeline clusters same origin and preserves existing Catalog matches',()=>{
 const manual=evidence([ai({rawGiftLabel:'mechanical keyboard'}),community()])
 const news={...manual[0],id:'automated-report',intelligence:undefined,sourceUrl:'https://news.example.org/article',domain:'news.example.org',publisher:'Synthetic Media',sourceRiskLevel:'A',signals:[{canonicalType:'mechanical_keyboard',growth:30,metric:'sales',period:'14d',giftContext:true,seasonal:false,shortLived:false}]}
 const r=aggregate([...manual,news],now,[])[0]
 assert.equal(r.independentSourceCount,3);assert.equal(r.catalogMatch,'existing');assert.equal(r.reviewStatus,'validated');assert.ok(r.confidence>aggregate([manual[1]],now,[])[0].confidence)
 const reprint={...news,id:'reprint',sourceUrl:'https://copy.example.org/article',publisher:'Other',reportName:'Synthetic report'}
 assert.equal(independentCount([{...news,reportName:'Synthetic report'},reprint]),1)
})
test('atomic import deduplicates normalized ranking items and export is reimportable/minimized',()=>{
 const root=temporary(),other=temporary()
 try {
 const result=saveManualBatch(envelope(['AirPods Pro','Bose QC Ultra','Sony WH-1000XM6'].map(rawGiftLabel=>ranking({rawGiftLabel}))),now,root,true)
 assert.equal(result.added,1);assert.equal(result.rejectedDuplicates,2)
 const saved=loadManual(root,true);assert.equal(saved.evidence[0].rawGiftLabel,'降噪耳机');assert.ok(saved.evidence[0].examples.length<=3)
 const file=exportManual(root,true),text=fs.readFileSync(file,'utf8')
 assert.doesNotMatch(text,/fullResponse|rawResponse|conversationTranscript|AirPods/)
 const imported=saveManualBatch(readImport(file),now,other,true);assert.equal(imported.evidence[0].id,saved.evidence[0].id)
 assert.equal(saveManualBatch(readImport(file),now,other,true).rejectedDuplicates,1)
 }finally{fs.rmSync(root,{recursive:true,force:true});fs.rmSync(other,{recursive:true,force:true})}
})
test('manual operations are network-free and never mutate automatic cadence or real synthetic namespace',async()=>{
 const root=temporary(),originalFetch=global.fetch;let calls=0
 global.fetch=async()=>{calls++;throw Error('network prohibited')}
 try {
 const auto=emptyState();auto.lastAttemptAt='2026-09-07T00:00:00.000Z';atomicJson(path.join(root,'state.json'),auto)
 const before=fs.readFileSync(path.join(root,'state.json'),'utf8')
 saveManualBatch(envelope([ai(),ai({provider:'xiaohongshu-ai'})]),now,root,true)
 const result=manualReview(root,true,now);assert.equal(result.synthetic,true)
 exportManual(root,true);assert.equal(fs.readFileSync(path.join(root,'state.json'),'utf8'),before)
 assert.equal(calls,0);assert.throws(()=>loadManual(root,false))
 const noSources=await collect(auto,sources,now,global.fetch);assert.equal(noSources.summary.successfulRun,false);assert.equal(auto.nextDueAt,null)
 }finally{global.fetch=originalFetch;fs.rmSync(root,{recursive:true,force:true})}
})
test('cycle skipped/completed tracking is optional; reports disclose automated/manual/consensus and synthetic',()=>{
 const root=temporary()
 try {
 saveManualBatch(envelope([ai()]),now,root,true)
 assert.equal(cycleForEvidence(loadManual(root,true).evidence,now).taobaoAI,'completed')
 setCycle('xiaohongshuAI','skipped',now,root,true)
 const data=combinedReview(emptyState(),loadManual(root,true),now)
 const report=renderReport(data.summary,data.candidates,data.evidence)
 for(const label of ['AUTOMATED SOURCES','MANUAL INTELLIGENCE','CROSS-SOURCE CONSENSUS','Manual Intelligence Due','SYNTHETIC','skipped'])assert.ok(report.includes(label),label)
 assert.equal(manualCycle('2026-09-21').cycleId,'2026-09-21')
 }finally{fs.rmSync(root,{recursive:true,force:true})}
})

test('explicit fad or meme classification cannot be promoted by strong corroboration',()=>{
 const fad=review([ai({trendNature:'fad'}),ranking()])[0]
 assert.equal(fad.trendType,'fad');assert.equal(fad.reviewStatus,'rejected')
 const meme=review([ai({rawGiftLabel:'收藏卡牌 网络梗'}),ranking()])[0]
 assert.equal(meme.reviewStatus,'rejected')
})

test('quantified authority and negative-direction conflict stay scoped to their gift type',()=>{
 const manual=evidence([ai()])[0]
 const news={...manual,id:'multi-article',intelligence:undefined,sourceUrl:'https://news.example.org/a',domain:'news.example.org',publisher:'Synthetic News',sourceRiskLevel:'A',extractedGiftTerms:['collectible_cards','mechanical_keyboard'],signals:[
 {canonicalType:'collectible_cards',growth:null,metric:null,period:null,giftContext:true,seasonal:false,shortLived:false},
 {canonicalType:'mechanical_keyboard',growth:30,metric:'sales',period:'14d',giftContext:true,seasonal:false,shortLived:false}]}
 const cards=aggregate([manual,news],now,[]).find(c=>c.id==='collectible_cards')
 assert.equal(cards.reviewStatus,'observed');assert.equal(cards.confidenceBreakdown.evidenceStrength,8)
 const changed={...news,signals:news.signals.map(s=>s.canonicalType==='mechanical_keyboard'?{...s,growth:-30}:s)}
 assert.deepEqual(aggregate([manual,changed],now,[]).find(c=>c.id==='collectible_cards'),cards)
})
test('re-entering an unchanged old article in another manual cycle cannot create persistence',()=>{
 const repeated=[ranking({sourceBasis:'majorMedia',observedAt:'2026-08-25',publishedAt:'2026-08-25'}),ranking({sourceBasis:'majorMedia',publishedAt:'2026-08-25'}),ai()]
 const c=review(repeated)[0];assert.equal(c.reviewStatus,'observed');assert.equal(c.confidenceBreakdown.persistence,0)
})

test('seasonal corroboration cannot override a fad rejection',()=>{
 const candidate=review([ai({trendNature:'fad'}),ranking({occasion:['qixi']})])[0]
 assert.equal(candidate.trendType,'fad');assert.equal(candidate.reviewStatus,'rejected')
})
test('provider choice cannot split one host and absent publishers do not merge unrelated hosts',()=>{
 assert.equal(independentCount(evidence([community(),community({provider:'community-manual',sourceUrl:'https://tieba.baidu.com/p/67890'})])),1)
 const rows=['one','two'].map(h=>community({provider:'community-manual',sourceUrl:`https://${h}.example.org/discussion`}))
 assert.equal(review(rows)[0].independentSourceCount,2);assert.equal(review(rows)[0].reviewStatus,'observed')
})
test('translated automated and manual statistics share provenance even across republication hosts',()=>{
 const manual=evidence([ranking({quantitative:{metric:'sales',changePercent:30,period:'yearOnYear'}})])[0]
 const automated={...manual,id:'original-news',intelligence:undefined,publisher:'Other Media',sourceUrl:'https://news.example.org/story',domain:'news.example.org',statisticsFingerprint:'legacy-chinese-fingerprint',signals:manual.signals.map(s=>({...s,metric:'销量',period:'同比'}))}
 assert.equal(independentCount([manual,automated]),1)
 assert.notEqual(aggregate([manual,automated],now,[])[0].reviewStatus,'catalogCandidate')
})
