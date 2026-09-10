import { createHash } from 'node:crypto'
import { definitions, matches, normalize } from '../catalog/canonicalize'
import { knownInterests } from '../catalog/existing-catalog-index'
import { safeFact, hasPII } from '../extract/pii-filter'
import { manualProviders, reliability } from './providers'
import { manualAIPrompts } from './manual-ai-prompts'
import { manualCycle } from './cycles'
import type { ManualInput, ManualEvidence } from './schema'
const fields=['provider','sourceType','sourceLabel','observedAt','region','queryTemplateId','sourceUrl','publisher','publishedAt','originUrl','reportName','claimType','rawGiftLabel','trendDirection','trendNature','priceBand','occasion','interests','sourceBasis','rank','quantitative','period','audience','notes']
const allowedOccasions=['birthday','holiday','anniversary','graduation','thankYou','housewarming','comfort','general','qixi','springFestival','mothersDay','fathersDay','teachersDay']
function invalid(field:string):never { throw new Error(`Invalid manual field: ${field}`) }
function object(value:any,keys:string[],field:string) {
 if(!value || typeof value!=='object' || Array.isArray(value) || Object.getPrototypeOf(value)!==Object.prototype || Object.keys(value).some(k=>!keys.includes(k))) invalid(field)
}
function fact(value:unknown,field:string,max=80):string {
 const clean=safeFact(value,max)
 if(!clean || /[<>\r\n]/.test(String(value)) || /(?:地址|住址|身份证|住在|家住|联系地址|contact|address|身份证号)[:：]?|\d{17}[\dXx]|\d+[号號].*(?:室|楼|棟)|\b\d+\s+.+\s+(?:street|road|avenue|lane)\b/iu.test(clean)) invalid(field)
 return clean
}
export function date(value:unknown,now:string,field='observedAt') {
 if(typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}\.\d{3}Z)?$/.test(value)) invalid(field)
 const iso=value.length===10?value+'T00:00:00.000Z':value
 const parsed=Date.parse(iso)
 if(!Number.isFinite(parsed) || new Date(parsed).toISOString()!==iso || parsed>Date.parse(now) || parsed<Date.parse('2000-01-01')) invalid(field)
 return iso
}
// Provenance only. Never passed to fetch. Platform-specific safe article/thread shapes preserve useful URLs without profiles/tokens.
export function manualUrl(value:unknown):string {
 if(typeof value!=='string' || value.length>500) invalid('sourceUrl')
 try {
 const u=new URL(value)
 const decoded=decodeURIComponent(u.pathname)
 if(u.protocol!=='https:' || u.username || u.password || u.port || u.hash || hasPII(decoded) || /[%\\\x00-\x20<>]/.test(decoded) || /(?:^|\/)(?:u|user|users|profile|profiles|author|space|account|login|passport|api|member)(?:[/.]|$)/i.test(decoded)) invalid('sourceUrl')
 if(!/^[a-z][a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname) || /(?:^|\.)(?:localhost|local|internal)$/.test(u.hostname) || u.hostname==='space.bilibili.com') invalid('sourceUrl')
 if(u.hostname==='mp.weixin.qq.com') {
   if(/^\/s\/[A-Za-z0-9_-]+$/.test(u.pathname) && !u.search) return u.href
   if(u.pathname!=='/s') invalid('sourceUrl')
   const keys=[...u.searchParams.keys()]
   if(new Set(keys).size!==keys.length || keys.some(k=>!['__biz','mid','idx','sn'].includes(k)) || !['__biz','mid','idx','sn'].every(k=>u.searchParams.has(k))) invalid('sourceUrl')
   if(!/^[A-Za-z0-9=]{1,80}$/.test(u.searchParams.get('__biz')!) || !/^\d{1,20}$/.test(u.searchParams.get('mid')!) || !/^\d{1,3}$/.test(u.searchParams.get('idx')!) || !/^[a-f0-9]{32}$/i.test(u.searchParams.get('sn')!)) invalid('sourceUrl')
   u.searchParams.sort();return u.href
 }
 if(u.search) invalid('sourceUrl')
 if(/(?:^|\.)tieba\.baidu\.com$/.test(u.hostname) && !/^\/p\/\d+$/.test(u.pathname)) invalid('sourceUrl')
 if(/(?:^|\.)bilibili\.com$/.test(u.hostname) && !/^\/video\/(?:BV[A-Za-z0-9]+|av\d+)\/?$/.test(u.pathname)) invalid('sourceUrl')
 return u.href
 } catch { return invalid('sourceUrl') }
}
export function normalizeGiftLabel(label:string) {
 const all=definitions(), exact=all.filter(d=>[d.id,d.nameZh,...d.aliases].some(a=>normalize(a)===normalize(label)))
 const found=exact.length?exact:all.filter(d=>d.aliases.some(a=>matches(label,a)))
 if(found.length!==1) invalid('rawGiftLabel: unknown or ambiguous; enter one generic concept')
 return found[0]
}
export function validateManual(input:unknown,now:string,synthetic=false):ManualEvidence {
 object(input,fields,'evidence/unknown keys')
 const v=input as ManualInput
 const provider=manualProviders.find(p=>p.id===v.provider)
 if(!provider || provider.sourceType!==v.sourceType) invalid('provider/sourceType')
 if(v.region!=='CN') invalid('region')
 if(!['trend','ranking','growth','recommendation','communitySignal'].includes(v.claimType)) invalid('claimType')
 const observedAt=date(v.observedAt,now)
 const label=fact(v.rawGiftLabel,'rawGiftLabel'), definition=normalizeGiftLabel(label)
 const result:ManualInput={provider:provider.id,sourceType:provider.sourceType,sourceLabel:fact(v.sourceLabel,'sourceLabel'),observedAt,region:'CN',claimType:v.claimType,rawGiftLabel:definition.nameZh}
 for(const key of ['publisher','reportName','notes'] as const) if(v[key]!==undefined) result[key]=fact(v[key],key,key==='notes'?180:80)
 for(const key of ['sourceUrl','originUrl'] as const) if(v[key]!==undefined) result[key]=manualUrl(v[key])
 if(v.publishedAt!==undefined) result.publishedAt=date(v.publishedAt,observedAt,'publishedAt')
 if(v.queryTemplateId!==undefined) {
   if(!manualAIPrompts.some(p=>p.id===v.queryTemplateId) || v.sourceType!=='platformAI') invalid('queryTemplateId')
   result.queryTemplateId=v.queryTemplateId
 }
 if(v.sourceType==='platformAI' && !result.queryTemplateId) invalid('queryTemplateId required')
 if(['publicArticle','publicRanking','communityDiscussion'].includes(v.sourceType) && !result.sourceUrl) invalid('sourceUrl required')
 if(['publicArticle','publicRanking'].includes(v.sourceType) && (!result.publisher || !result.publishedAt)) invalid('publisher/publishedAt required')
 if(v.provider==='wechat-public-article' && new URL(result.sourceUrl!).hostname!=='mp.weixin.qq.com') invalid('WeChat URL')
 if(v.provider==='tieba-manual' && new URL(result.sourceUrl!).hostname!=='tieba.baidu.com') invalid('Tieba URL')
 if(v.provider==='bilibili-manual' && !['www.bilibili.com','bilibili.com'].includes(new URL(result.sourceUrl!).hostname)) invalid('Bilibili URL')
 const direction=v.trendDirection??'unknown'
 if(!['rising','stable','falling','unknown'].includes(direction)) invalid('trendDirection')
 result.trendDirection=direction
 if(v.trendNature!==undefined) {if(!['evergreen','seasonal','fad','unknown'].includes(v.trendNature)) invalid('trendNature');result.trendNature=v.trendNature}
 if(/网络梗|昙花一现|短期爆红|\bmeme\b/i.test(label)) result.trendNature='fad'
 if(v.priceBand!==undefined) {
   const m=typeof v.priceBand==='string' && v.priceBand.match(/^(?:CNY )?(\d{1,6})[-–](\d{1,6})$/)
   if(!m || Number(m[1])>Number(m[2]) || Number(m[2])>100000) invalid('priceBand')
   result.priceBand=`CNY ${Number(m[1])}–${Number(m[2])}`
 }
 for(const key of ['occasion','interests'] as const) if(v[key]!==undefined) {
   if(!Array.isArray(v[key]) || v[key]!.length>8 || v[key]!.some(x=>typeof x!=='string' || !(key==='occasion'?allowedOccasions.includes(x):knownInterests.has(x)))) invalid(key)
   result[key]=[...new Set(v[key])].sort()
 }
 if(v.period!==undefined) {if(!['14d','30d','90d'].includes(v.period)) invalid('period');result.period=v.period}
 if(v.sourceType==='searchTrend' && !v.period) invalid('period required')
 if(v.audience!==undefined) {if(!['youngAdults18to25','students','adultRecipients','general'].includes(v.audience)) invalid('audience');result.audience=v.audience}
 const basis=v.sourceBasis??'unknown'
 if(!['officialSalesRanking','officialQuantifiedData','majorMedia','industryResearch','publicArticle','personalBlog','unknown'].includes(basis)) invalid('sourceBasis')
 if(!['publicArticle','publicRanking'].includes(v.sourceType) && basis!=='unknown') invalid('sourceBasis cannot upgrade AI/community')
 result.sourceBasis=basis
 if(v.rank!==undefined) {if(!Number.isInteger(v.rank)||v.rank<1||v.rank>1000||v.sourceType!=='publicRanking') invalid('rank');result.rank=v.rank}
 if(v.quantitative!==undefined) {
   object(v.quantitative,['metric','changePercent','period'],'quantitative')
   const q=v.quantitative
   if(!['publicArticle','publicRanking'].includes(v.sourceType) || !['sales','orders','transactions','demand'].includes(q.metric) || !Number.isFinite(q.changePercent) || q.changePercent < -100 || q.changePercent>10000 || !['14d','30d','90d','yearOnYear','monthOnMonth'].includes(q.period)) invalid('quantitative')
   if((q.changePercent>0 && direction!=='rising')||(q.changePercent<0 && direction!=='falling')) invalid('quantitative direction conflict')
   result.quantitative={metric:q.metric,changePercent:q.changePercent,period:q.period}
 }
 if(basis==='officialSalesRanking' && (v.sourceType!=='publicRanking'||v.claimType!=='ranking'||!result.rank)) invalid('official ranking requires ranked position')
 if(basis==='officialQuantifiedData' && !result.quantitative) invalid('official quantified data requires numbers')
 const host=result.sourceUrl?new URL(result.sourceUrl).hostname.replace(/^www\./,''):''
 // Labels never manufacture independence; all URLs on a host share a conservative family.
 const platformFamily=/taobao\.com$|tmall\.com$/.test(host)?'platform:taobao':/xiaohongshu\.com$/.test(host)?'platform:xiaohongshu':null
 const sourceFamily=platformFamily || provider.family || 'host:'+host
 const policy=reliability(v.sourceType,basis)
 const identity=[provider.id,sourceFamily,result.sourceUrl||'',observedAt.slice(0,10),definition.id,v.claimType,direction]
 const id='manual-'+createHash('sha256').update(JSON.stringify(identity)).digest('hex').slice(0,24)
 return {...result,id,acquisitionMode:'manual',normalizedGiftType:definition.id,examples:definition.examples.slice(0,3),evidenceStrength:policy.strength,sourceReliability:policy.weight,reliabilityTier:policy.tier,requiresCorroboration:true,sourceFamily,cycleId:manualCycle(observedAt).cycleId,synthetic}
}
export function inputFromEvidence(e:ManualEvidence):ManualInput {
 return Object.fromEntries(fields.filter(k=>e[k]!==undefined).map(k=>[k,e[k]])) as unknown as ManualInput
}
export function validateEnvelope(value:unknown,now:string,synthetic:boolean) {
 object(value,['schemaVersion','synthetic','evidence'],'import envelope')
 const v=value as any
 if(v.schemaVersion!=='gift-trend-discovery.manual-intelligence.v1' || v.synthetic!==synthetic || !Array.isArray(v.evidence) || v.evidence.length<1 || v.evidence.length>200) invalid('envelope version/synthetic/size')
 return v.evidence.map(row=>validateManual(row,now,synthetic)) as ManualEvidence[]
}
