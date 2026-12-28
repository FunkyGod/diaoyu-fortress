import fs from 'node:fs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const root='art/symbols/',runtime='public/assets/art/'
for(let dir of ['sprites_boss','sprites_tier3','emblems'])fs.mkdirSync(runtime+dir,{recursive:true})
const gold='url(#gold)',dark='#481b19',red='#c33119',amber='#fba52c',shine='#fff5ad'
const path=(d,c=gold,w=6,edge=dark)=>'<path d="'+d+'" fill="'+c+'" stroke="'+edge+'" stroke-width="'+w+'"/>'
const g=(tr,d)=>'<g transform="'+tr+'">'+d+'</g>'
const ellipse=(x,y,w,h,c=gold,st=5,col=dark)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+w+'" ry="'+h+'" fill="'+c+'" stroke="'+col+'" stroke-width="'+st+'"/>'
const star=(x,y,s)=>g('translate('+x+' '+y+')scale('+s+')',path('M0 -15L4 -4L13 0L4 4L0 15L-4 4L-13 0L-4 -4Z',shine,1.8,amber))
const both=d=>d+g('translate(300 0)scale(-1 1)',d)
const defs='<defs><linearGradient id="gold" x1="0" y1="0" x2="0.15" y2="1"><stop stop-color="#fffaad"/><stop offset=".4" stop-color="#ffd259"/><stop offset=".75" stop-color="#f49c22"/><stop offset="1" stop-color="#ffdf77"/></linearGradient><radialGradient id="clay" cx=".35" cy=".2" r=".83"><stop stop-color="#ee9c42"/><stop offset=".52" stop-color="#bd5c28"/><stop offset="1" stop-color="#691e17"/></radialGradient></defs>'
const svg=(body,size)=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+size+'" height="'+size+'" viewBox="0 0 300 300" stroke-linejoin="round" stroke-linecap="round">'+defs+body+'</svg>'
const line=(d,w=5,c=gold)=>path(d,'none',w,c)
const flame=path('M0 0 C-18 -6 -27 -19 -18 -39 Q-15 -30 -9 -29 C-18 -51 12 -60 6 -77 C33 -55 6 -41 22 -37 Q28 -39 32 -53 Q40 -33 29 -18 Q21 -4 0 0Z','#fa4715',3,'#9e2813')+path('M0 -4 Q-17 -9 -16 -23 Q-10 -17 -9 -20 Q-6 -37 8 -55 Q4 -29 17 -28 Q27 -28 28 -34 Q24 -12 0 -4Z','#ffb008',0)+path('M0 -4Q-11 -8 6 -32Q4 -19 19 -21Q9 -3 0 -4Z','#fff492',0)
const pot=ellipse(0,1,34,33,'url(#clay)',3.5)+path('M-32 1Q-4 18 32 0L31 8Q7 21 -31 10Z',gold,2)+ellipse(0,-29,16,5,amber,3)+ellipse(0,-30,11,3,dark,0)+ellipse(-12,-16,5,3,shine,0)+path('M-5 12L0 7L5 12L0 18Z',red,1.5)
const embers=[[23,129,.59],[272,155,.43],[74,254,.46],[99,280,.35],[283,95,.63],[256,237,.65]].map(q=>star(...q)).join('')
const fireLayer=svg(embers+
g('translate(225 160)rotate(10)scale(.83)',flame)+
g('translate(66 127)rotate(-12)scale(.90)',pot+g('translate(0 -28)scale(.76)',flame))+
g('translate(-12 -70)scale(1.025)',path('M92 198Q86 182 95 180Q100 178 105 184Q113 175 120 185Q128 195 120 202Q114 209 102 208Q94 206 92 198Z','#ffc38b',3)+
path('M116 180Q122 173 132 180L136 199Q127 208 117 207Q129 192 116 180Z',gold,2.8))+
line('M188 194Q206 208 234 203',4,'#ffbd34')+path('M203 201L211 193L218 202L210 211Z',red,2,'#ffdd66')+
line('M62 69Q76 77 108 42M193 29Q212 33 226 50M234 65L255 73L253 87',3,'#ffb629')+
g('translate(75 66) rotate(-25)',ellipse(0,0,11,9,gold,2)+path('M-5 0L0 -6L5 0L0 6Z',red,1.4))+
g('translate(215 44)',ellipse(0,0,9,8,gold,2)+ellipse(0,0,4,4,red,1.5))+
path('M121 207Q146 210 174 207L185 220Q156 224 117 218Z',red,2.5)+line('M121 215Q149 221 180 217',2,shine),1024)
fs.writeFileSync(root+'unit_fire_t3_overlay.svg',fireLayer)
const entries=[
['city','钓鱼城','守土','城门守住，背后的山城才安全。','#165b51',
path('M69 210V140H231V210H180V188A30 30 0 0 0 120 188V210Z')+path('M92 142V109H208V142Z','#b6341f')+path('M54 94Q101 113 150 62Q199 113 246 94L219 126H81Z')+ellipse(150,146,39,39,red,5,amber)+'<text x="150" y="167" font-size="59" text-anchor="middle" fill="#fff2af" font-weight="bold" font-family="SimHei">守</text>'],
['whip','上帝之鞭','征服与压力','黑金旗扬起时，大汗会催动身边的骑兵。','#472033',
path('M98 78Q136 56 167 77Q195 93 222 73L221 148L201 140L195 151L179 140Q144 123 98 150Z','#201a26',6,amber)+path('M96 203L96 57',gold,9,gold)+path('M155 79L174 109L155 130L135 109Z')+line('M84 226Q116 161 177 172C232 184 215 226 176 216Q145 206 168 189',10)],
['crossbow','连弩','警觉与速度','双箭连发，先拦住疾行的轻骑。','#10645e',
both(line('M63 161Q84 111 143 120M65 161L148 206',10)+path('M117 196L117 101H102L122 74L143 101H129V196Z'))+ellipse(150,204,18,18)],
['catapult','礌石','地利与破阵','借山势抛出礌石，震散成群的敌军。','#703e26',
path('M71 199L137 101L202 199H180L137 139L91 199Z')+line('M81 98L203 183M70 201H216',13)+ellipse(84,96,26,23)+ellipse(209,86,19,19)+line('M123 71Q153 57 177 69',5)+both(ellipse(95,204,20,20))],
['fire','火油','烟火与灼烧','陶罐盛火，专克披着铁甲的冲车。','#812b25',
g('translate(148 183)scale(1.49)',pot+g('translate(0 -29)scale(.78)',flame))],
['heavy','神臂弩','工艺与决心','重弩穿甲，瞄准大汗和亲卫。','#1f385d',
both(path('M148 118L102 122L62 161L67 186L94 152L148 144Z')+line('M70 179L151 209',6))+path('M138 221V112H115L150 63L185 112H162V221Z')+path('M150 135L168 154L150 173L132 154Z',red,4)],
['drum','战鼓','同心与号令','鼓点催阵，身边的守军一齐加速。','#862528',
both(line('M77 124Q55 145 74 174M62 108Q32 147 57 186',5)+line('M145 155L99 75',9)+ellipse(99,75,12,12))+ellipse(150,157,65,65)+ellipse(150,157,45,45,red,4)+Array.from({length:12},(_,i)=>g('rotate('+i*30+' 150 157)',ellipse(150,102,4,4,dark,0))).join('')+star(150,157,2)]
]
for(const [key,name,sym,desc,col,body] of entries){
 const frame=ellipse(150,150,140,140,col,7,dark)+ellipse(150,150,133,133,'none',5,gold)+ellipse(150,150,121,121,'none',2,amber)+both(path('M34 132L46 150L34 168L23 150Z',gold,3))+star(150,34,.93)+star(150,266,.93)
 fs.writeFileSync(root+key+'.svg',svg(frame+body,512))
}
fs.writeFileSync(root+'badges.json',JSON.stringify(entries.map(([key,name,symbol,desc])=>({key,name,symbol,desc,file:'assets/art/emblems/'+key+'.png'})),null,2))
const pictures=['unit_crossbow_t3','unit_catapult_t3','unit_fire_t3','unit_heavy_t3','unit_drummer_t3','boss_phase_1','boss_phase_2','boss_phase_3']
const browser=await chromium.launch({channel:'chrome',headless:true})
const results={}
try{
const page=await browser.newPage()
const read=f=>'data:image/'+(f.endsWith('svg')?'svg+xml':'png')+';base64,'+fs.readFileSync(f).toString('base64')
const save=(f,v)=>fs.writeFileSync(f,Buffer.from(v.split(',')[1],'base64'))
for(const key of [...pictures,...entries.map(e=>e[0])]){
 const badge=!pictures.includes(key)
 const fire=key==='unit_fire_t3',intro=key==='boss_phase_1'
 const src=read(badge?root+key+'.svg':intro?'art/characters/enemy_boss_1.png':fire?'art/characters/unit_fire_4.png':root+key+'_source.png')
 const out=await page.evaluate(async({src,fire,badge,overlay, intro})=>{
   const img=async url=>{let i=new Image;i.src=url;await i.decode();return i}
   const make=(w,h=w)=>{let c=document.createElement('canvas');c.width=w;c.height=h;let ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';return ctx}
   const image=await img(src),W=image.width,H=image.height,base=make(W,H);base.drawImage(image,0,0)
   if(fire)base.drawImage(await img(overlay),0,0,W,H)
   const raw=base.getImageData(0,0,W,H),d=raw.data
   let l=W,r=0,t=H,b=0
   for(let i=0;i<d.length;i+=4){
      if(!fire&&!intro&&!badge){
         const p=Math.min(d[i],d[i+2])-d[i+1]
         const a=Math.max(0,Math.min(1,1-(p-8)/222))
         d[i+3]=Math.round(255*a)
         if(p>8){
             d[i]=Math.max(0,(d[i]-255*(1-a))/Math.max(a,.01))
             d[i+1]/=Math.max(a,.01)
             d[i+2]=Math.max(0,(d[i+2]-255*(1-a))/Math.max(a,.01))
             if(a<.13)d[i+3]=0
         }
      }
      if(d[i+3]>110){let x=i/4%W,y=Math.floor(i/4/W);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
   }
   base.putImageData(raw,0,0)
   const size=badge?512:1024,res=make(size)
   const w=r-l+1,h=b-t+1,k=(size-(badge?34:88))/Math.max(w,h)
   res.drawImage(base.canvas,l-1,t-1,w+2,h+2,(size-k*(w+2))/2,badge?(size-k*(h+2))/2:980-(h+1)*k,k*(w+2),k*(h+2))
   const mini=make(256);mini.drawImage(res.canvas,0,0,256,256)
   const check=res.getImageData(0,0,size,size).data
   let empty=size,opaque=0,pink=0
   for(let i=0;i<check.length;i+=4)if(check[i+3]>0){const x=i/4%size,y=Math.floor(i/4/size);empty=Math.min(empty,x,y,size-1-x,size-1-y);if(check[i+3]>240)opaque++;if(check[i]>180&&check[i+2]>180&&check[i+1]<65)pink++}
   return {big:res.canvas.toDataURL(),small:mini.canvas.toDataURL('image/webp',.975),stats:{source:[W,H],sourceBox:[l,t,r,b],size,empty,opaque,pink}}
 },{src,fire,intro,badge,overlay:fire?read(root+'unit_fire_t3_overlay.svg'):null})
 results[key]=out.stats
 console.log(key,out.stats.empty,out.stats.opaque,out.stats.pink,out.stats.sourceBox)
 assert(out.stats.empty>=(badge?12:30)&&out.stats.opaque>90000&&out.stats.pink<20)
 if(badge)save(runtime+'emblems/'+key+'.png',out.big)
 else{
   save('art/characters/'+key+'.png',out.big)
   if(key.startsWith('boss'))save(runtime+'sprites_boss/'+key+'.webp',out.small)
   else save(runtime+'sprites_tier3/'+key.replace('_t3','')+'.webp',out.small)
   save(runtime+'gallery/'+(key.startsWith('boss')?'enemy_':'')+key+'.webp',out.small)
 }
}
fs.writeFileSync(root+'image_checks.json',JSON.stringify(results,null,2))
}finally{await browser.close()}

