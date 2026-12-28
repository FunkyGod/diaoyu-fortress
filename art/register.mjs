import fs from 'node:fs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {createHash} from 'node:crypto'
const names={unit_crossbow:'连弩手',unit_catapult:'投石兵',unit_fire:'火油兵',unit_heavy:'神臂弩',unit_drummer:'战鼓手',enemy_light:'轻骑斥候',enemy_shield:'铁盾骑兵',enemy_archer:'弓骑手',enemy_ram:'攻城冲车',enemy_shaman:'长生天萨满',enemy_elite:'怯薛重骑',enemy_boss:'蒙哥大汗'}
const srcs={defenders:['unit_crossbow','unit_catapult'],oil:['unit_fire','unit_heavy'],drums:['unit_drummer','enemy_shaman'],riders:['enemy_light','enemy_shield'],bows:['enemy_archer','enemy_elite'],boss:['enemy_ram','enemy_boss']}
const root='public/assets/art/',config=root+'manifest.json'
const data=JSON.parse(fs.readFileSync(config,'utf8').replace(/^\uFEFF/,''))
data.version=Math.max(1,data.version||0)
data.backgrounds.battle='assets/art/battle_bg.jpg'
const files=[data.backgrounds.battle]
const imgs=[]
for(const [key,name] of Object.entries(names)){
 const type=key.startsWith('unit_')?'units':'enemies'
 data.sprites[key]='assets/art/sprites/'+key+'.webp'
 data.portraits[key]='assets/art/portraits/'+key+'.webp'
 files.push(data.sprites[key],data.portraits[key])
 data.gallery[type]=data.gallery[type].filter(x=>x.key!==key)
 const variants=new Set()
 for(let i=1;i<=4;i++){
  const id=key+'_'+i
  const file='assets/art/gallery/'+id+'.webp'
  files.push(file)
  data.gallery[type].push({key,name,variant:['整装','出阵','警戒','欢庆'][i-1],file})
  const orig='art/characters/'+id+'.png'
  const buf=fs.readFileSync(orig)
  variants.add(createHash('sha256').update(buf).digest('hex'))
  assert(buf.readUInt32BE(16)===1024&&buf.readUInt32BE(20)===1024&&buf[25]===6)
  imgs.push(orig)
 }
 assert.equal(variants.size,4)
}
const models=[
 {key:'maiya',name:'麦芽',role:'草原坐骑',desc:'青绿鞍垫配一枚黄铜小铃，走路时鬃毛和尾巴跟着摆动。',animation:'Trot',credit:'Blender'},
 {key:'ram',name:'卷角冲车',role:'攻城器械',desc:'四轮向前，金色羊首在木架中蓄力撞击。',animation:'Charge',credit:'Sculta'},
 {key:'drum',name:'小虎战鼓',role:'助威器械',desc:'两只鼓槌交替敲响朱漆战鼓。',animation:'Beat',credit:'Sculta'}
]
for(const m of models){
 m.path='assets/models/'+m.key+'.glb';m.preview='assets/models/'+m.key+'.png'
 files.push(m.path,m.preview)
 const b=fs.readFileSync('public/'+m.path)
 const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)))
 assert(g.animations.some(a=>a.name===m.animation))
 data.models=data.models.filter(x=>x.key!==m.key);data.models.push(m)
}
for(const f of files)assert(fs.statSync('public/'+f).size>0)
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage();let minBorder=999
 for(const path of imgs){
  const result=await page.evaluate(async b=>{
   const i=new Image();i.src='data:image/png;base64,'+b;await i.decode()
   const c=document.createElement('canvas');c.width=c.height=1024;const ctx=c.getContext('2d');ctx.drawImage(i,0,0)
   const pixels=ctx.getImageData(0,0,1024,1024).data
   let border=999,count=0,pink=0
   for(let i=0;i<pixels.length;i+=4){
    if(pixels[i+3]<=12)continue
    const x=i/4%1024,y=(i/4096)|0
    border=Math.min(border,x,y,1023-x,1023-y);count++
    if(pixels[i]>175&&pixels[i+2]>175&&pixels[i+1]<65)pink++
   }
   return {border,count,pink}
  },fs.readFileSync(path).toString('base64'))
  assert(result.border>22&&result.count>125000&&result.pink<12,path+' '+JSON.stringify(result));minBorder=Math.min(minBorder,result.border)
 }
 console.log({count:imgs.length,minBorder,paths:files.length})
}finally{await browser.close()}
fs.writeFileSync(config,JSON.stringify(data,null,2)+'\n')
const table=Object.keys(names).map(key=>'| '+names[key]+' | '+[1,2,3,4].map(i=>key+'_'+i+'.png').join('、')+' | '+key+' |').join('\n')
const sheetTable=Object.entries(srcs).map(([s,keys])=>'| '+s+(s==='defenders'?'.svg | 4096 × 2048':'.png | 1774 × 887')+' | '+keys.map(k=>names[k]).join('、')+' |').join('\n')
const doc='# 钓鱼城·上帝之鞭　角色与器械美术\n\n'+
'## 角色\n\n'+
'角色原稿放在 art/sources/。每行四个姿态，先后为整装、出阵、警戒和欢庆。投石兵与连弩手采用可编辑的矢量造型。其余十类由原画图集拆分，单格约 444 × 444 像素，再统一排入 1024 × 1024 透明画布。放大不增加原始细节。\n\n'+
'| 文件 | 原稿尺寸 | 上行与下行 |\n| --- | --- | --- |\n'+sheetTable+'\n\n'+
'art/characters/ 包含下表 48 个 1024 × 1024 RGBA PNG。art/lineup.png 是 1152 × 864 角色总览。游戏运行目录为 public/assets/art/，sprites/<资源键>.webp 为 256 × 256 战场图，sprites/<资源键>.png 另备首款 1024 × 1024 原图，portraits/<资源键>.webp 为 144 × 144 小图，gallery/<资源键>_1.webp 至 _4.webp 为 256 × 256 图鉴。manifest.json 按 src/game/assets.ts 的 ArtManifest 结构登记 5 类守军、7 类敌军和三件模型。\n\n'+
'| 用途 | 透明立绘文件 | 资源键 |\n| --- | --- | --- |\n'+table+'\n\n'+
'## 战场\n\nart/sources/diaoyu_pass.png 是 941 × 1672 的山道原画。public/assets/art/battle_bg.jpg 为 1080 × 1920 的 9∶16 运行版，登记为 battle。左上方进谷、中央留空、底部城楼。建议保持横向全幅，顶部入口约在横向 20%，城门中心在纵向 91% 左右，程序仍需绘制山道和棋位。封面、胜负和剧情图由主程序另行管理。\n\n'+
'## 三维资源\n\n以下 glTF 均为米制、Y 轴向上、朝向 +Z，位于 public/assets/models/。\n\n'+
'| 模型 | 三角面 | 动作 | 预览与用途 |\n| --- | --- | --- | --- |\n'+
'| maiya.glb | 23,016 | Idle、Walk、Trot、Hello | maiya.png，480 × 420，22 骨骼、单材质草原小马 |\n'+
'| maiya_hd.glb | 83,448 | 同上 | art/models/Maiya_3D.png，1500 × 1350，展示用细节版 |\n'+
'| ram.glb | 9,760 | Charge，1.6 秒 | ram.png，768 × 768，四轮旋转与撞头伸缩 |\n'+
'| drum.glb | 23,224 | Beat，1.2 秒 | drum.png，768 × 768，两只鼓槌轮流敲击 |\n\n'+
'麦芽原画是 art/sources/Maiya_Concept.png，1536 × 1024。art/models/Maiya.blend 和 make_pony.py 为可编辑源文件。Walk 和 Trot 是原地循环，匹配移动速度分别为每秒 0.60 米和 1.275 米，需按缩放和播放倍率修正。麦芽未装配骑手。\n\n'+
'冲车和战鼓是 Sculta 命名部件动画。art/models/ram/ 与 art/models/drum/ 各保留 recipe.sculta、未添加动作的 model.glb、preview.png 及 report.json。输出经逐件封闭性检查，连接件允许搭接，不适合作为一体打印件。车轮滚动一圈对应模型前进约 1.571 米。两个器械动画用 Three.js 复载取样，记录在 art/models/checks.json。马匹的落脚与动画复查见 motion_checks.json 和 viewer_checks.json。\n\n'+
'## 在项目根目录重建\n\n依次执行 node art/defenders.mjs、node art/unpack.mjs、node art/rig.mjs、node art/register.mjs。图集拆分和验收依赖本机 Chrome、playwright-core 与 Three.js。注册脚本只更新本批角色和模型键，保留清单中其余项目。'
fs.writeFileSync('art/MANIFEST.md',doc+'\n')

