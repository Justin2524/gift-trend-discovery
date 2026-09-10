require('./register.cjs')
process.env.GTD_CATALOG_FILE=require('node:path').resolve(__dirname,'../examples/catalog.synthetic.json')
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {policyReason,safeUrl,validateRegistry,DAY,MAX_BODY_BYTES}=require('../src/config/policy.ts')
const {parseRobots,robotsAllows}=require('../src/fetch/robots.ts')
const {RateLimit}=require('../src/fetch/rate-limit.ts')
const {PublicFetcher,retryAfter}=require('../src/fetch/fetch-public-page.ts')
const {extractPage}=require('../src/extract/extract-signals.ts')
const {safeFact}=require('../src/extract/pii-filter.ts')
const {definitions}=require('../src/catalog/canonicalize.ts')
const {dedupe}=require('../src/catalog/semantic-dedupe.ts')
const {existingCatalogIndex}=require('../src/catalog/existing-catalog-index.ts')
const {aggregate,independentCount}=require('../src/trend/aggregate.ts')
const {emptyState,acquireLock,atomicJson,loadState}=require('../src/local-store.ts')
const {dueCheck,markSuccess}=require('../src/scheduler/due-check.ts')
const {launchAgent}=require('../src/scheduler/launch-agent.ts')
const {collect}=require('../src/run.ts')
const {sources}=require('../src/config/sources.ts')
const at='2026-09-07T01:00:00.000Z'
const source=()=>({domain:'example.org',publisher:'Synthetic Research',riskLevel:'A',enabled:true,robotsCheckedAt:at,robotsStatus:'reviewed',termsUrl:'https://example.org/terms',termsCheckedAt:at,automatedAccess:'allowed',requiresLogin:false,approvalNote:'Synthetic test approval only',maxRequestsPerRun:10,minimumDelayMs:5000,paths:['/news'],seeds:['https://example.org/news/a'],articlePattern:'^/news/'})
const html=(body='收藏卡牌销量同比增长30%，适合作为礼物。',date=at)=>`<html><head><title>中国合成消费报告</title><meta property="article:published_time" content="${date}"></head><body><article>${body}</article></body></html>`
const evidence=(body,pub='Synthetic Research',url='https://example.org/news/a',run=at)=>extractPage(html(body,run),url,{...source(),publisher:pub},run,run).evidence
const response=(body,status=200,headers={})=>new Response(status===304?null:body,{status,headers:{'content-type':'text/html',...headers}})
function fakeClient(responses,s=source(),state=emptyState()) {
 let time=Date.parse(at),calls=[]
 const client=new PublicFetcher(s,state,async(url,options)=>{calls.push({url,options});const r=responses.shift();if(!r)throw Error('unexpected request');return r},()=>time,async ms=>{time+=ms})
 return {client,calls,state}
}
const robots=(body='User-agent: *\nAllow: /')=>response(body,200,{'content-type':'text/plain'})
test('unsafe policies make zero requests including robots',async()=>{
 for(const patch of [{enabled:false},{automatedAccess:'unclear'},{automatedAccess:'disallowed'},{riskLevel:'C'},{riskLevel:'D'},{riskLevel:'E'},{requiresLogin:true},{termsCheckedAt:null},{robotsCheckedAt:null},{minimumDelayMs:0}]) {
 const {client,calls}=fakeClient([],{...source(),...patch});assert.equal(await client.page(source().seeds[0]),null);assert.equal(calls.length,0)
 }
 assert.equal(policyReason({...source(),domain:'mp.weixin.qq.com'}),'unsafeSource')
 assert.throws(()=>validateRegistry([source(),source()]))
})
test('safe URLs reject credentials, UGC, arbitrary hosts, query PII, local IP and encoded escapes',()=>{
 for(const url of ['http://example.org/news/a','https://example.org/news/a?token=x','https://example.org/news/a#comment','https://evil.org/news/a','https://example.org/user/123','https://example.org/news/profile/123','https://example.org/news/13800138000','https://example.org/news/%2fuser/1','https://127.0.0.1/news/a','https://u:p@example.org/news/a'])assert.equal(safeUrl(url,source()),null,url)
 assert.equal(safeUrl(source().seeds[0],source()),source().seeds[0])
})
test('robots longest rule, wildcard, anchor, group specificity, merging and escaped octets',()=>{
 const r=parseRobots('User-agent: *\nDisallow: /news\nAllow: /news/public\nDisallow: /*.pdf$')
 assert.equal(robotsAllows(r,'https://example.org/news/private'),false)
 assert.equal(robotsAllows(r,'https://example.org/news/public/a'),true)
 assert.equal(robotsAllows(r,'https://example.org/a.pdf'),false)
 assert.equal(robotsAllows(r,'https://example.org/a.pdf/x'),true)
 const exact=parseRobots('User-agent: *\nDisallow: /\nUser-agent: GiftTrendDiscovery\nDisallow: /a\nUser-agent: GiftTrendDiscovery\nAllow: /a/b\nCrawl-delay: 8')
 assert.equal(robotsAllows(exact,'https://example.org/other'),true)
 assert.equal(robotsAllows(exact,'https://example.org/a/b'),true)
 assert.equal(exact.delay,8000)
 assert.equal(robotsAllows(parseRobots('User-agent: *\nDisallow: /%7Eabc'),'https://example.org/~abc'),false)
 assert.equal(robotsAllows(parseRobots('User-agent: *\nDisallow: /礼物'),'https://example.org/%E7%A4%BC%E7%89%A9'),false)
 assert.equal(robotsAllows(parseRobots('User-agent: *\nDisallow: /a\nAllow: /a'),'https://example.org/a'),true)
})
test('robots unavailable, disallow, stale cache and budgets fail closed',async()=>{
 let f=fakeClient([robots('User-agent: *\nDisallow: /news')]);assert.equal(await f.client.page(source().seeds[0]),null);assert.equal(f.calls.length,1);assert.equal(f.client.metrics.robotsBlocks,1)
 f=fakeClient([response('',404)]);assert.equal(await f.client.page(source().seeds[0]),null);assert.equal(f.calls.length,1)
 f=fakeClient([robots()],{...source(),maxRequestsPerRun:1});await f.client.page(source().seeds[0]);assert.equal(f.calls.length,1)
 const state=emptyState();state.sourceState['example.org']={robots:parseRobots('User-agent: *\nAllow: /'),robotsAt:'2026-01-01T00:00:00Z'}
 f=fakeClient([robots('User-agent: *\nDisallow: /')],source(),state);await f.client.page(source().seeds[0]);assert.equal(f.calls.length,1)
})
test('rate limits are bounded and spaced',async()=>{
 let now=0,waits=[];const rate=new RateLimit(3,5000,()=>now,async ms=>{waits.push(ms);now+=ms})
 assert.equal(await rate.take(),true);assert.equal(await rate.take(),true);assert.equal(await rate.take(),true);assert.equal(await rate.take(),false)
 assert.deepEqual(waits,[5000,5000])
})
test('401/403/429 stop source; Retry-After survives invocations',async()=>{
 for(const status of [401,403,429]) {
 const f=fakeClient([robots(),response('',status,{'retry-after':'172800'})]);await f.client.page(source().seeds[0]);await f.client.page('https://example.org/news/b');assert.equal(f.calls.length,2)
 assert.ok(Date.parse(f.state.sourceState['example.org'].blockedUntil)>=Date.parse(at)+2*DAY)
 const again=fakeClient([],source(),f.state);await again.client.page(source().seeds[0]);assert.equal(again.calls.length,0)
 }
 assert.equal(retryAfter('Wed, 09 Sep 2026 01:00:00 GMT',Date.parse(at)),Date.parse(at)+2*DAY)
})
test('challenge, redirects and oversized streaming bodies never extract or retry',async()=>{
 for(const body of ['CAPTCHA','请先登录','cf-chl-challenge','enable javascript to continue']) {
 const f=fakeClient([robots(),response(body)]);assert.equal(await f.client.page(source().seeds[0]),null);assert.equal(f.state.sourceState['example.org'].requiresReview,true)
 }
 let f=fakeClient([robots(),response('',302,{location:'https://evil.org/'})]);await f.client.page(source().seeds[0]);assert.equal(f.calls.length,2)
 f=fakeClient([robots(),response('a'.repeat(MAX_BODY_BYTES+1))]);assert.equal(await f.client.page(source().seeds[0]),null)
 assert.ok(f.client.events.some(e=>e.reason==='responseTooLarge'))
})
test('304 sends validators without retaining HTML or inventing evidence',async()=>{
 const state=emptyState(),url=source().seeds[0]
 state.cache[url]={etag:'"test"',lastModified:'Mon, 07 Sep 2026 00:00:00 GMT',evidenceIds:['old']}
 const f=fakeClient([robots(),response('',304)],source(),state)
 assert.deepEqual(await f.client.page(url),{cached:true})
 assert.equal(f.calls[1].options.headers['If-None-Match'],'"test"')
 assert.ok(f.calls[1].options.headers['If-Modified-Since'])
 assert.equal(f.calls[1].options.redirect,'manual')
 assert.equal(f.calls[1].options.credentials,'omit')
 assert.equal(f.calls[1].options.headers['User-Agent'],'GiftTrendDiscovery/0.1.0')
 assert.deepEqual(state.evidence,[])
 assert.ok(!JSON.stringify(state).includes('<html'))
})
test('SKU/brand variations collapse and title/body PII/comments never persist',()=>{
 const e=evidence('Topps NBA 球星卡、宝可梦收藏卡与游戏王卡牌是礼物。')
 assert.deepEqual(e.extractedGiftTerms,['collectible_cards'])
 assert.deepEqual(evidence('Jellycat 与 IP 毛绒适合作为礼物。').extractedGiftTerms,['collectible_plush'])
 const page=extractPage(html('机械键盘适合作为礼物。<section id="comments">收藏卡牌销量同比增长99%，礼物 @synthetic_user</section><div class="author">demo@example.org</div>'),source().seeds[0],source(),at,at)
 assert.deepEqual(page.evidence.extractedGiftTerms,['mechanical_keyboard']);assert.equal(page.evidence.signals[0].growth,null)
 assert.doesNotMatch(JSON.stringify(page),/synthetic_user|demo@|comments/)
 for(const v of ['demo@example.org','13800138000','@synthetic_user','uid: 1234','profile/1234'])assert.equal(safeFact(v),null)
 const unsafe=html().replace('中国合成消费报告','@synthetic_user')
 assert.equal(extractPage(unsafe,source().seeds[0],source(),at,at).evidence,null)
 assert.equal(extractPage('<title>无结构</title>收藏卡牌礼物',source().seeds[0],source(),at,at).evidence,null)
})
test('quantification is sentence local and conservative for multi-type statistics',()=>{
 const e=evidence('收藏卡牌销量同比增长30%，适合作为礼物。机械键盘是礼物。')
 assert.equal(e.signals.find(s=>s.canonicalType==='collectible_cards').growth,30)
 assert.equal(e.signals.find(s=>s.canonicalType==='mechanical_keyboard').growth,null)
 assert.equal(evidence('收藏卡牌与机械键盘销量同比增长30%，都是礼物。').signals[0].growth,null)
})
test('fictional two-item catalog indexed; exact IDs/families and near duplicates',()=>{
 const index=existingCatalogIndex();assert.equal(index.length,2);assert.equal(new Set(index.map(g=>g.family)).size,2)
 assert.equal(dedupe(definitions().find(d=>d.id==='mechanical_keyboard')).catalogMatch,'existing')
 const definition={...definitions()[0],id:index[0].id,nameZh:'synthetic',aliases:[],families:[],nearFamilies:[]}
 assert.equal(dedupe(definition).catalogMatch,'existing')
 assert.equal(dedupe({...definition,id:'synthetic',families:[index[0].family]}).catalogMatch,'existing')
 assert.equal(dedupe({...definition,id:'synthetic',nearFamilies:[index[0].family]}).catalogMatch,'nearDuplicate')
})
test('syndicated origins, report names, identical statistics cluster transitively',()=>{
 const a=evidence('收藏卡牌销量同比增长30%，礼物。','Publisher A')
 const b={...a,id:'b',publisher:'Publisher B',sourceUrl:'https://second.org/a',reportName:'合成趋势报告'}
 const c={...a,id:'c',publisher:'Publisher C',sourceUrl:'https://third.org/a',statisticsFingerprint:null,reportName:'合成趋势报告'}
 assert.equal(independentCount([a,b,c]),1)
 assert.equal(independentCount([a,{...b,statisticsFingerprint:null,reportName:null}]),2)
})
test('trend states, seasonal/fad, authority rule and existing catalog protection',()=>{
 const a=evidence('收藏卡牌销量同比增长30%，礼物。','A')
 assert.equal(aggregate([a],at,[at])[0].reviewStatus,'discovered')
 const b=evidence('收藏卡牌是礼物。','B','https://second.org/a')
 const validated=aggregate([a,b],at,[at])[0];assert.equal(validated.reviewStatus,'catalogCandidate');assert.equal(validated.independentSourceCount,2)
 const onlyB=aggregate([{...a,sourceRiskLevel:'B'},b],at,[at])[0];assert.equal(onlyB.reviewStatus,'observed')
 const seasonal=aggregate([evidence('七夕收藏卡牌销量同比增长30%，礼物。')],at,[at])[0];assert.equal(seasonal.trendType,'seasonal')
 const fad=aggregate([evidence('收藏卡牌是短期爆红的网络梗礼物。')],at,[at])[0];assert.equal(fad.trendType,'fad');assert.equal(fad.reviewStatus,'rejected')
 const keyboard=aggregate([evidence('机械键盘销量同比增长30%，礼物。','A'),evidence('机械键盘是礼物。','B','https://second.org/a')],at,[at])[0]
 assert.equal(keyboard.catalogMatch,'existing');assert.notEqual(keyboard.reviewStatus,'catalogCandidate')
})
test('three independent recent sources validate; undated/stale/future signals cannot validate',()=>{
 const records=['A','B','C'].map((p,i)=>evidence('收藏卡牌是礼物。',p,`https://example.org/news/${i}`))
 assert.equal(aggregate(records,at,[at])[0].reviewStatus,'catalogCandidate')
 for(const date of [null,'2025-01-01T00:00:00Z','2027-01-01T00:00:00Z']) {
 assert.equal(aggregate(records.map(e=>({...e,publishedAt:date})),at,[at])[0].reviewStatus,'rejected')
 }
})
test('two separate biweekly fresh runs validate; repeated or same-day polling does not',()=>{
 const next=new Date(Date.parse(at)+14*DAY).toISOString()
 const a=evidence('收藏卡牌销量同比增长30%，礼物。')
 const b=evidence('收藏卡牌销量同比增长40%，礼物。','Synthetic Research','https://example.org/news/b',next)
 assert.equal(aggregate([a,b],next,[at,next])[0].reviewStatus,'catalogCandidate')
 assert.notEqual(aggregate([a],next,[at,next])[0].reviewStatus,'catalogCandidate')
 assert.notEqual(aggregate([a,{...b,runIds:[at]}],next,[at,next])[0].reviewStatus,'catalogCandidate')
 assert.deepEqual(aggregate([a,b],next,[at,next]),aggregate([a,b],next,[at,next]))
})
test('day 13/14 cadence, failed run keeps anchor, daily idempotency',()=>{
 const state=emptyState();markSuccess(state,at)
 assert.equal(dueCheck(state,new Date(Date.parse(at)+13*DAY).toISOString()),'not due')
 assert.equal(dueCheck(state,new Date(Date.parse(at)+14*DAY).toISOString()),'due')
 const previous=state.nextDueAt;state.lastAttemptAt=state.nextDueAt
 assert.equal(dueCheck(state,state.nextDueAt),'already attempted within 24h');assert.equal(state.nextDueAt,previous)
 assert.equal(dueCheck(state,new Date(Date.parse(at)+15*DAY).toISOString()),'due')
})
test('disabled registry sample makes zero requests and never anchors clock',async()=>{
 const state=emptyState();const result=await collect(state,sources,at,()=>{throw Error('must not request')})
 assert.equal(result.summary.requestsMade,0);assert.equal(result.summary.successfulRun,false);assert.equal(state.nextDueAt,null);assert.deepEqual(result.candidates,[])
})
test('LaunchAgent stable paths, XML escaping and no month-day cron',()=>{
 assert.throws(()=>launchAgent('/private/tmp/node','/srv/gift-research','/srv/gift-data'))
 const xml=launchAgent('/opt/homebrew/bin/node','/srv/A & B','/srv/gift-data')
 assert.match(xml,/A &amp; B/);assert.match(xml,/<integer>9<\/integer>/);assert.doesNotMatch(xml,/<key>Day<\/key>|sudo|private\/tmp/)
})
test('atomic state and process lock prevent overlapping invocations',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'gift-trend-test-'))
 try {const unlock=acquireLock(root);assert.equal(acquireLock(root),null);const state=emptyState();atomicJson(path.join(root,'state.json'),state);assert.deepEqual(loadState(root),state);unlock();const again=acquireLock(root);assert.ok(again);again()}
 finally {fs.rmSync(root,{recursive:true,force:true})}
})

test('source failure isolation, real collector success and 304 do not invent cross-run evidence',async()=>{
 const state=emptyState(),second={...source(),domain:'second.org',publisher:'Independent research',seeds:['https://second.org/news/a']}
 const clock=new Date().toISOString()
 for(const domain of ['example.org','second.org'])state.sourceState[domain]={robots:parseRobots('User-agent: *\nAllow: /'),robotsAt:clock}
 const result=await collect(state,[source(),second],clock,async url=>url.includes('example.org')?response('',403):response(html('收藏卡牌销量同比增长30%，是礼物。',clock),200,{etag:'"v1"'}))
 assert.equal(result.summary.successfulRun,true);assert.equal(result.summary.status,'partial');assert.equal(result.summary.http403,1)
 assert.equal(state.lastSuccessfulRunAt,clock);assert.equal(state.nextDueAt,new Date(Date.parse(clock)+14*DAY).toISOString())
 const ids=[...state.evidence[0].runIds]
 const cached=await collect(state,[second],clock,async()=>response('',304))
 assert.equal(cached.summary.requestsMade,1);assert.deepEqual(state.evidence[0].runIds,ids)
})
test('mainland scope and future dates are not silently inferred',()=>{
 const raw=html().replace('中国合成消费报告','海外消费报告')
 assert.equal(extractPage(raw,source().seeds[0],source(),at,at).reason,'mainlandContextMissing')
 assert.equal(extractPage(html(undefined,'2027-01-01'),source().seeds[0],source(),at,at).evidence.publishedAt,null)
})

test('semantic comments, Person and data-comment nodes never supply signals or links',()=>{
 for(const attrs of ['itemprop="comment"','itemtype="https://schema.org/Comment"','role="comment"','aria-label="comments"','data-comment-id="synthetic"','itemtype="https://schema.org/Person"']) {
 const result=extractPage(html(`<div ${attrs}>收藏卡牌销量同比增长30%，是礼物。<a href="/news/ugc">UGC</a></div>机械键盘是礼物。`),source().seeds[0],source(),at,at)
 assert.deepEqual(result.evidence.extractedGiftTerms,['mechanical_keyboard'],attrs);assert.deepEqual(result.links,[],attrs)
 }
})
test('minor edits, old publications, same-origin reprints and unchanged metrics cannot validate persistence',()=>{
 const next=new Date(Date.parse(at)+14*DAY).toISOString()
 const first=evidence('收藏卡牌销量同比增长30%，是礼物。')
 const minor=extractPage(html('七夕收藏卡牌销量同比增长30%，是礼物。',at),first.sourceUrl,source(),next,next).evidence
 assert.notEqual(first.id,minor.id)
 for(const second of [minor,{...minor,sourceUrl:'https://example.org/news/reprint'},
 {...minor,sourceUrl:'https://example.org/news/new',publishedAt:next}]) {
 const candidate=aggregate([first,second],next,[at,next])[0]
 assert.notEqual(candidate.reviewStatus,'catalogCandidate');assert.equal(candidate.confidenceBreakdown.persistence,0)
 }
})
