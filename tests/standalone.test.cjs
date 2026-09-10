require('./register.cjs')
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {existingCatalogIndex}=require('../src/catalog/existing-catalog-index.ts')
const {definitions}=require('../src/catalog/canonicalize.ts')
const {dedupe}=require('../src/catalog/semantic-dedupe.ts')
const example=path.resolve(__dirname,'../examples/catalog.synthetic.json')
test('standalone defaults to an empty catalog; explicitly selected fictional catalog supports matching',()=>{
 const before=process.env.GTD_CATALOG_FILE
 try {
 delete process.env.GTD_CATALOG_FILE
 assert.deepEqual(existingCatalogIndex(),[])
 assert.equal(dedupe(definitions().find(d=>d.id==='mechanical_keyboard')).catalogMatch,'newCandidate')
 process.env.GTD_CATALOG_FILE=example
 assert.equal(existingCatalogIndex().length,2)
 assert.equal(dedupe(definitions().find(d=>d.id==='mechanical_keyboard')).catalogMatch,'existing')
 }finally{if(before===undefined)delete process.env.GTD_CATALOG_FILE;else process.env.GTD_CATALOG_FILE=before}
})
test('local catalog boundary rejects extra fields, personal identifiers, duplicate IDs and malformed records',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'catalog-boundary-')),file=path.join(dir,'catalog.json'),before=process.env.GTD_CATALOG_FILE
 const valid=JSON.parse(fs.readFileSync(example,'utf8'))
 try {
 process.env.GTD_CATALOG_FILE=file
 for(const patch of [{extra:'not allowed'},{gifts:[{...valid.gifts[0],email:'fictional@example.org'}]},{gifts:[valid.gifts[0],valid.gifts[0]]},{gifts:[{...valid.gifts[0],name:'fictional@example.org'}]},{gifts:[{...valid.gifts[0],minPrice:-1}]},{gifts:[{...valid.gifts[0],interests:['unknown-tag']}]},{gifts:[null]}]) {
 fs.writeFileSync(file,JSON.stringify({...valid,...patch}));assert.throws(()=>existingCatalogIndex())
 }
 }finally{if(before===undefined)delete process.env.GTD_CATALOG_FILE;else process.env.GTD_CATALOG_FILE=before;fs.rmSync(dir,{recursive:true,force:true})}
})

test('catalog families matching curated canonical IDs do not create ambiguous definitions',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'catalog-overlap-')),file=path.join(dir,'catalog.json'),before=process.env.GTD_CATALOG_FILE
 try {
 const data=JSON.parse(fs.readFileSync(example,'utf8'));data.gifts=[{...data.gifts[0],id:'demo-cards',family:'collectible-cards',name:'Fictional card gift',nameZh:'示例卡牌礼物'}]
 fs.writeFileSync(file,JSON.stringify(data));process.env.GTD_CATALOG_FILE=file
 const matches=definitions().filter(d=>d.id==='collectible_cards')
 assert.equal(matches.length,1);assert.equal(dedupe(matches[0]).catalogMatch,'existing')
 const {normalizeGiftLabel}=require('../src/manual/validation.ts')
 assert.equal(normalizeGiftLabel('collectible cards').id,'collectible_cards')
 assert.equal(normalizeGiftLabel('Fictional card gift').id,'collectible_cards')
 delete process.env.GTD_CATALOG_FILE
 assert.throws(()=>normalizeGiftLabel('Fictional card gift'))
 }finally{if(before===undefined)delete process.env.GTD_CATALOG_FILE;else process.env.GTD_CATALOG_FILE=before;fs.rmSync(dir,{recursive:true,force:true})}
})
