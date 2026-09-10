import type { ManualSourceType, SourceBasis, Strength } from './schema'
export const manualProviders: {id:string;label:string;sourceType:ManualSourceType;acquisitionMode:'manual';family?:string}[] = [
 {id:'taobao-ai',label:'Taobao AI / 千问购物助手',sourceType:'platformAI',acquisitionMode:'manual',family:'platform:taobao'},
 {id:'xiaohongshu-ai',label:'Xiaohongshu AI / 点点',sourceType:'platformAI',acquisitionMode:'manual',family:'platform:xiaohongshu'},
 {id:'wechat-public-article',label:'WeChat public article',sourceType:'publicArticle',acquisitionMode:'manual'},
 {id:'public-ranking-manual',label:'Public rankings',sourceType:'publicRanking',acquisitionMode:'manual'},
 {id:'public-article-manual',label:'Public article / research',sourceType:'publicArticle',acquisitionMode:'manual'},
 {id:'tieba-manual',label:'Tieba',sourceType:'communityDiscussion',acquisitionMode:'manual',family:'platform:tieba'},
 {id:'bilibili-manual',label:'Bilibili',sourceType:'communityDiscussion',acquisitionMode:'manual',family:'platform:bilibili'},
 {id:'baidu-index-manual',label:'Baidu Index',sourceType:'searchTrend',acquisitionMode:'manual',family:'platform:baidu-index'},
 {id:'community-manual',label:'Public community',sourceType:'communityDiscussion',acquisitionMode:'manual'},
 {id:'owner-observation',label:'Owner observation',sourceType:'manualObservation',acquisitionMode:'manual',family:'owner-observation'}
]
export const reliabilityPolicy: Record<SourceBasis,{tier:number;weight:number;strength:Strength}> = {
 officialSalesRanking:{tier:1,weight:1,strength:'strong'}, officialQuantifiedData:{tier:1,weight:1,strength:'strong'},
 majorMedia:{tier:2,weight:0.8,strength:'medium'},industryResearch:{tier:2,weight:0.8,strength:'medium'},
 publicArticle:{tier:4,weight:0.4,strength:'weak'},personalBlog:{tier:5,weight:0.2,strength:'weak'},unknown:{tier:5,weight:0.2,strength:'weak'}
}
export function reliability(type:ManualSourceType,basis:SourceBasis='unknown') {
 if(type==='platformAI') return {tier:4,weight:0.4,strength:'weak' as const}
 if(type==='communityDiscussion'||type==='manualObservation') return reliabilityPolicy.unknown
 if(type==='searchTrend') return {tier:4,weight:0.4,strength:'weak' as const}
 return reliabilityPolicy[basis]
}
