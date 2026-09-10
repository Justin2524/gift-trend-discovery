export const PROMPT_VERSION = 'v1'
export const manualAIPrompts = [
 ['general','最近两周中国大陆 18–25 岁年轻人中，有哪些明显变热的礼物类型？不要给具体 SKU 或品牌，请按礼物类型总结。'],
 ['male-recipient','最近中国大陆年轻人送男朋友的礼物中，哪些类型明显更流行？不要给具体 SKU。'],
 ['female-recipient','最近中国大陆年轻人送女朋友的礼物中，哪些类型明显更流行？不要给具体 SKU。'],
 ['low-budget','最近中国大陆 100–300 元预算中，有哪些新兴或明显升温的礼物类型？'],
 ['mid-budget','最近中国大陆 300–800 元预算中，有哪些新兴或明显升温的礼物类型？'],
 ['higher-budget','最近中国大陆 800–1500 元预算中，有哪些新兴或明显升温的礼物类型？'],
 ['emerging-gifts','最近有哪些以前不太常被当作礼物，但现在开始越来越多人送的东西？'],
 ['interest-economy','最近年轻人的兴趣消费里，哪些品类正在越来越适合作为礼物？']
].map(([id,prompt])=>({id:`${id}.${PROMPT_VERSION}`,version:PROMPT_VERSION,prompt}))
