import fs from 'node:fs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const file='public/assets/art/manifest.json'
const original=fs.readFileSync(file,'utf8')
const prev=JSON.parse(original), m=structuredClone(prev)
const verify=JSON.parse(fs.readFileSync('art/round3/validation.json','utf8'))
assert(m.backgrounds.battle)
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage()
 for (const id of ['menu','victory','defeat']){
    const url='assets/art/keyart/'+id+'_bg.jpg'
    const jpeg=fs.readFileSync('public/'+url)
    assert.equal(jpeg.readUInt16BE(0),0xffd8)
    assert(jpeg.length<=900000)
    const size=await p.evaluate(async url=>{const i=new Image();i.src=url;await i.decode();return [i.width,i.height]},'data:image/jpeg;base64,'+jpeg.toString('base64'))
    assert.deepEqual(size,[1080,1920])
    console.log(id,size,jpeg.length)
    if(id in m.backgrounds)assert.equal(m.backgrounds[id],url)
    m.backgrounds[id]=url
 }
}finally{await browser.close()}
for(const [key,name,role,animation,desc] of [
 ['rider_light','轻骑斥候','草原轻骑','Attack','紫袍斥候俯身送出短矛，麦芽小跑时，他跟着马鞍一起起伏。'],
 ['heavy','神臂弩','守军重器','Shoot','铁臂架起巨弩，弦响箭出，双肩稳稳接住后坐力。'],
 ['fire','火油兵','守军火攻','Throw','火妞双手托起陶罐，朝山道抛出一道火光。'],
 ['catapult','投石兵','守军破阵','Shoot','投石兵将礌石放进投篮，退手后，长臂把石弹抛向山道。'],
 ['drummer','战鼓手','守军助威','Beat','两支鼓槌交替敲落，给城头的伙伴们打气。']
]){
 const item={key,name,role,desc,animation,credit:'Blender',path:'assets/models/'+key+'.glb',preview:'assets/models/'+key+'.png'}
 assert.equal(fs.statSync('public/'+item.path).size,verify[key].bytes)
 assert(verify[key].clips[animation]&&verify[key].clips.Idle&&fs.existsSync('public/'+item.preview))
 const prior=m.models.find(o=>o.key===key)
 if(prior)assert.deepEqual(prior,item);else m.models.push(item)
}
assert.deepEqual({...m,backgrounds:prev.backgrounds,models:m.models.slice(0,prev.models.length)},prev)
for(const [k,v] of Object.entries(prev.backgrounds))assert.equal(m.backgrounds[k],v)
assert.equal(fs.readFileSync(file,'utf8'),original)
const next=JSON.stringify(m,null,2)+'\n'
if(original!==next)fs.writeFileSync(file,next)
console.log('Retained',prev.models.length,'models and existing keys.',m.models.map(o=>o.key),m.backgrounds)
