import fs from 'node:fs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const file='public/assets/art/manifest.json'
const source=fs.readFileSync(file,'utf8')
const prior=JSON.parse(source),m=structuredClone(prior)
function extend(obj,key,val){if(key in obj)assert.deepEqual(obj[key],val);else obj[key]=val}
function add(arr,item,match){let found=arr.find(match);if(found)assert.deepEqual(found,item);else arr.push(item)}
m.tierSprites??={};m.bossPhases??={};m.emblems??=[]
const jobs=[]
const check=(path,n)=>jobs.push({path,n})
for(let role of ['crossbow','catapult','fire','heavy','drummer']){
 const key='unit_'+role,name=m.gallery.units.find(i=>i.key===key).name
 const path='assets/art/sprites_tier3/'+key+'.webp'
 const file='assets/art/gallery/'+key+'_t3.webp'
 extend(m.tierSprites,key,path)
 add(m.gallery.units,{key,name,variant:'三阶觉醒',file},o=>o.file===file)
 check('art/characters/'+key+'_t3.png',1024);check('public/'+path,256);check('public/'+file,256)
}
for(let k=1;k<=3;k++){
 const key='enemy_boss',name='蒙哥大汗',variant=['','登场','暴怒','折鞭'][k]
 const path='assets/art/sprites_boss/boss_phase_'+k+'.webp'
 const file='assets/art/gallery/enemy_boss_phase_'+k+'.webp'
 if(k>1)extend(m.bossPhases,k===2?'enraged':'defeated',path)
 add(m.gallery.enemies,{key,name,variant,file},o=>o.file===file)
 check('art/characters/boss_phase_'+k+'.png',1024);check('public/'+path,256);check('public/'+file,256)
}
for(const item of JSON.parse(fs.readFileSync('art/symbols/badges.json','utf8'))){
 add(m.emblems,item,o=>o.key===item.key)
 check('public/'+item.file,512)
}
for(const [key,name,role,desc,animation,credit] of [
 ['gate','钓鱼城城楼','守土象征','城头的守字旗迎风展开，朱檐下两盏红灯守着山门。','FlagWave','Sculta'],
 ['crossbowman','连弩手','守军象征','小弩稳住双脚，举弩瞄准，松弦之后收回双手。','Shoot','Blender'],
 ['whip_flag','上帝之鞭','征服象征','黑金战旗带动骑兵加速，盘起的金鞭提醒守将留意军阵。','Wave','Sculta']
]){
 const path='assets/models/'+key+'.glb',preview='assets/models/'+key+'.png'
 const bin=fs.readFileSync('public/'+path)
 const gltf=JSON.parse(bin.subarray(20,20+bin.readUInt32LE(12)))
 assert(gltf.animations.some(a=>a.name===animation))
 add(m.models,{key,name,role,desc,animation,credit,path,preview},o=>o.key===key)
 check('public/'+preview,768)
}
function retained(a,b){
 if(Array.isArray(a)){assert.deepEqual(a,b.slice(0,a.length));return}
 if(typeof a==='object'&&a!==null){for(const [k,v] of Object.entries(a))retained(v,b[k]);return}
 assert.deepEqual(a,b)
}
retained(prior,m)
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage()
 for(const {path,n} of jobs){
  let data=fs.readFileSync(path)
  if(n===512||n===1024)assert.equal(data[25],6)
  const result=await page.evaluate(async src=>{
    const img=new Image();img.src=src;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0)
    const d=ctx.getImageData(0,0,c.width,c.height).data
    let safe=c.width
    for(let j=3;j<d.length;j+=4)if(d[j]){
      let x=(j>>2)%c.width,y=Math.floor(j/4/c.width)
      safe=Math.min(safe,x,y,c.width-1-x,c.height-1-y)
    }
    return [c.width,c.height,safe]
  },'data:image/'+path.split('.').pop()+';base64,'+data.toString('base64'))
  assert(result[0]===n&&result[1]===n&&result[2]>=(n===1024?30:n===768?0:5),path+' '+result)
 }
}finally{await browser.close()}
assert.equal(fs.readFileSync(file,'utf8'),source,'Manifest changed, retry to merge')
fs.writeFileSync(file,JSON.stringify(m,null,2)+'\n')
console.log(JSON.stringify({imagesChecked:jobs.length,units:m.gallery.units.length,enemies:m.gallery.enemies.length,models:m.models.map(o=>o.key),tier:m.tierSprites,boss:m.bossPhases,emblems:m.emblems.map(e=>e.key),oldEntriesRetained:true},null,2))

