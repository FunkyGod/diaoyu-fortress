// Texture atlas unpacker. Usage: node art/unpack.mjs
import fs from 'node:fs'
import {chromium} from 'playwright-core'
import path from 'node:path'
const sheets={defenders:['unit_crossbow','unit_catapult'],oil:['unit_fire','unit_heavy'],drums:['unit_drummer','enemy_shaman'],riders:['enemy_light','enemy_shield'],bows:['enemy_archer','enemy_elite'],boss:['enemy_ram','enemy_boss']}
const out='public/assets/art'
for (const dir of [out+'/sprites',out+'/gallery',out+'/portraits','art/characters']) fs.mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage()
 const image=path=>'data:image/'+(path.endsWith('.svg')?'svg+xml':'png')+';base64,'+fs.readFileSync(path).toString('base64')
 const save=(name,src)=>fs.writeFileSync(name,Buffer.from(src.split(',')[1],'base64'))
 const items=[]
 for(const [s,keys] of Object.entries(sheets)){
   const file='art/sources/'+s+(s==='defenders'?'.svg':'.png')
   if(!fs.existsSync(file))continue
   const parts=await page.evaluate(async ({src,alpha})=>{
      const img=new Image();img.src=src;await img.decode()
      const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';return ctx}
      const W=img.width,H=img.height,base=canvas(W,H);base.drawImage(img,0,0)
      const pixels=base.getImageData(0,0,W,H),d=pixels.data
      const xhist=[new Uint32Array(W),new Uint32Array(W)],yhist=new Uint32Array(H)
      for(let i=0;i<d.length;i+=4){
        let r=d[i],g=d[i+1],b=d[i+2]
        if(!alpha){
          const p=Math.min(r,b)-g
          const a=Math.max(0,Math.min(1,1-(p-9)/225))
          d[i+3]=Math.round(255*a)
          if(p>9){
             d[i]=Math.max(0,(r-255*(1-a))/Math.max(a,.01))
             d[i+1]=g/Math.max(a,.01)
             d[i+2]=Math.max(0,(b-255*(1-a))/Math.max(a,.01))
             if(a<.17)d[i+3]=0
          }
        }
        if(d[i+3]>100){let x=(i/4)%W,y=Math.floor(i/4/W);xhist[+(y>=H/2)][x]++;yhist[y]++}
      }
      base.putImageData(pixels,0,0)
      const closest=(hist,m,r)=>{let s=m,t=Infinity;for(let x=Math.round(m-r);x<m+r;x++){let val=hist[x]+Math.abs(x-m)*.005;if(val<t){s=x;t=val}}return s}
      const cut=closest(yhist,H/2,.06*H)
      const res=[]
      for(let j=0;j<2;j++){
        const cuts=[0,...[1,2,3].map(k=>closest(xhist[j],W*k/4,W*.04)),W]
        for(let k=0;k<4;k++){
          const x0=cuts[k],x1=cuts[k+1],y0=j===0?0:cut,y1=j===0?cut:H
          let l=x1,r=x0,t=y1,b=y0
          for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(d[4*(y*W+x)+3]>125){
             l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
          }
          const w=r+1-l,h=b+1-t,dim=Math.max(w,h)/.93
          const stamp=(size)=>{let c=canvas(size,size);c.drawImage(base.canvas,l-2,t-2,w+4,h+4,size/2-(2+w/2)*size/dim,.963*size-(h+2)*size/dim,(w+4)*size/dim,(h+4)*size/dim);return c.canvas}
          const large=stamp(1024),mini=stamp(256),icon=stamp(144)
          res.push({png:large.toDataURL(),webp:mini.toDataURL('image/webp',.94),icon:icon.toDataURL('image/webp',.94),info:[w,h,Math.min(l-x0,x1-r,t-y0,y1-b),xhist[j][x0],yhist[cut]]})
        }
      }
      return res
   },{src:image(file),alpha:s==='defenders'})
   console.log(s,parts.map(p=>p.info))
   for (let j=0;j<8;j++){
      let key=keys[j>>2],id=key+'_'+(j%4+1)
      save('art/characters/'+id+'.png',parts[j].png)
      save(out+'/gallery/'+id+'.webp',parts[j].webp)
      if(j%4===0){save(out+'/sprites/'+key+'.png',parts[j].png);save(out+'/sprites/'+key+'.webp',parts[j].webp);save(out+'/portraits/'+key+'.webp',parts[j].icon)}
      items.push(parts[j].icon)
   }
 }
 const overview=await page.evaluate(async items=>{
    const c=document.createElement('canvas');c.width=8*144;c.height=144*Math.ceil(items.length/8);let ctx=c.getContext('2d')
    for(let i=0;i<items.length;i++){let x=i%8*144,y=Math.floor(i/8)*144;ctx.fillStyle=i%8<4?'#f6e6cb':'#d7e4db';ctx.fillRect(x,y,144,144);const img=new Image();img.src=items[i];await img.decode();ctx.drawImage(img,x,y)}
    return c.toDataURL()
 },items)
 save('art/lineup.png',overview)
 const bg=await page.evaluate(async src=>{const i=new Image();i.src=src;await i.decode();const c=document.createElement('canvas');c.width=1080;c.height=1920;let ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(i,0,0,c.width,c.height);const copy=(w,h)=>{const t=document.createElement('canvas');t.width=w;t.height=h;t.getContext('2d').drawImage(c,0,0,w,h);return t.toDataURL()};return[c.toDataURL('image/jpeg',.94),copy(324,576)]},image('art/sources/diaoyu_pass.png'))
 save(out+'/battle_bg.jpg',bg[0]);save('art/battle_preview.png',bg[1])
}finally{await browser.close()}

