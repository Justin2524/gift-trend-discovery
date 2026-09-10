import { parseDocument } from 'htmlparser2'
import { createHash } from 'node:crypto'
import type { SourcePolicy, TrendEvidence, Signal } from '../schema'
import { safeUrl } from '../config/policy'
import { definitions, matches } from '../catalog/canonicalize'
import { safeFact } from './pii-filter'
export const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,24)
const excluded = /comment|reply|profile|author|username|avatar|social|footer|sidebar|related|recommend|评论|用户/i
const ignored = new Set(['script','style','nav','footer','aside','form','iframe','noscript','svg','button'])
function isExcluded(node: any): boolean {
 const a=node.attribs || {}
 const semantic=[a.class,a.id,a.itemprop,a.itemtype,a.role,a['aria-label'],a['data-testid'],
   ...Object.keys(a).filter(k=>/^data-(?:comment|reply|user|author|profile)/i.test(k))].filter(Boolean).join(' ')
 return ignored.has(node.name) || excluded.test(semantic) || /schema\.org\/(?:Comment|Person|UserComments)/i.test(semantic)
}
function text(node: any): string {
 if (node.type === 'text') return node.data
 if (isExcluded(node)) return ''
 return (node.children || []).map(text).join(' ')
}
function nodes(node: any, predicate: (n: any) => boolean): any[] {
 if (isExcluded(node)) return []
 return [...(predicate(node) ? [node] : []), ...(node.children || []).flatMap(n=>nodes(n,predicate))]
}
export function extractPage(html: string, url: string, source: SourcePolicy, fetchedAt: string, runId: string): { evidence: TrendEvidence | null, links: string[], reason: string | null } {
 const doc = parseDocument(html, {decodeEntities:true})
 const meta = (key: string) => nodes(doc,n=>n.name==='meta' && [n.attribs.name,n.attribs.property].includes(key))[0]?.attribs.content
 const title = safeFact(meta('og:title') || text(nodes(doc,n=>n.name==='title')[0] || {}),100)
 const links = [...new Set<string>(nodes(doc,n=>n.name==='a').map(n=>{
   try { return safeUrl(new URL(n.attribs.href,url).href,source) } catch { return null }
 }).filter((v): v is string=>!!v && new RegExp(source.articlePattern).test(new URL(v).pathname)))].slice(0,30)
 const roots = nodes(doc,n=>n.name==='article' || n.attribs?.itemprop==='articleBody')
 if (!roots.length || !title) return {evidence:null, links, reason:'noSafeArticleStructure'}
 // Only isolated editorial article roots. No fallback to whole-page text.
 const body = roots.map(text).join(' ').replace(/\s+/g,' ').slice(0,200000)
 if (!/中国|大陆|国内|全国|人民币/.test(title+' '+body)) return {evidence:null,links,reason:'mainlandContextMissing'}
 const rawDate = meta('article:published_time') || nodes(doc,n=>n.name==='time' && !!n.attribs.datetime)[0]?.attribs.datetime
 const parsed = typeof rawDate==='string' && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(rawDate) ? Date.parse(rawDate) : NaN
 const publishedAt = Number.isFinite(parsed) && parsed<=Date.parse(fetchedAt) ? new Date(parsed).toISOString() : null
 const lexicon=definitions()
 const signals: Signal[] = []
 // Sentence-local metrics prevent attaching the growth of one product to another.
 const sentences = body.split(/[。！？!?;；\n]/).filter(s=>s.length<=600)
 for (const d of lexicon) {
   const matching = sentences.filter(s=>d.aliases.some(a=>matches(s,a)))
   if (!matching.length) continue
   let growth: number | null=null, metric: string | null=null, period: string | null=null
   for (const sentence of matching) {
     // Ambiguous multi-type sentences never become quantified evidence.
     const types = lexicon.filter(t=>t.aliases.some(a=>matches(sentence,a)))
     const m=sentence.match(/(销量|销售额|成交额|订单量|交易额|需求)[^。；]{0,12}(同比|环比)(?:增长|上升|增加)\s*(\d+(?:\.\d+)?)\s*[%％]/)
     if (m && types.length===1 && Number(m[3])<=10000) { metric=m[1]; period=m[2]; growth=Number(m[3]); break }
   }
   signals.push({canonicalType:d.id,growth,metric,period,
     giftContext:matching.some(s=>/礼物|礼赠|送礼|赠礼|gift/i.test(s)),
     seasonal:matching.some(s=>/七夕|春节|母亲节|父亲节|教师节|毕业季|圣诞|中秋/.test(s)),
     shortLived:matching.some(s=>/昙花一现|短期爆红|网络梗|一时热潮/.test(s))})
 }
 if (!signals.length) return {evidence:null,links,reason:'noGiftTerms'}
 const reportName = safeFact(body.match(/《([^》]{3,60}(?:报告|白皮书))》/)?.[1],60)
 const originPublisher = ['NIQ','CBNData','京东','什么值得买','人民网','央视网','经济参考报'].find(p=>new RegExp('(?:来源[：:]|发布方[：:]|据)\\s*'+p).test(body)) || null
 const originUrl = safeUrl(meta('original-source') || '')
 const statistics = signals.filter(s=>s.growth!==null).map(s=>[s.canonicalType,s.metric,s.growth,s.period]).sort()
 const evidence: TrendEvidence = {id:'',sourceUrl:url,domain:source.domain,publisher:source.publisher,publishedAt,fetchedAt,pageTitle:title,
 sourceRiskLevel:source.riskLevel,extractedGiftTerms:signals.map(s=>s.canonicalType),signals,
 originPublisher,reportName,originUrl,statisticsFingerprint:statistics.length ? hash(statistics):null,runIds:[runId]}
 evidence.id=hash([url,publishedAt,signals,reportName,originPublisher])
 return {evidence,links,reason:null}
}
