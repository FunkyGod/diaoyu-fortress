import fs from 'node:fs'
import {chromium} from 'playwright-core'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage()
 for(const id of ['menu','victory','defeat','story_intro']){
   const file='art/keyart/'+id
   const data=await p.evaluate(async ([url,shade,cover])=>{
      const img=new Image();img.src=url;await img.decode()
      const c=document.createElement('canvas')
      c.width=img.width>img.height?img.width:1080;c.height=img.width>img.height?img.height:1920
      const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high'
      const f=cover ? .78 : 1;ctx.drawImage(img,(1-f)*img.width/2,(1-f)*img.height/2,img.width*f,img.height*f,0,0,c.width,c.height);if(shade){
        // The in-world embroidered banner device, drawn separately from the scene.
        ctx.save();ctx.translate(718,544);ctx.rotate(-.16)
        const gold=ctx.createLinearGradient(0,-47,0,47)
        gold.addColorStop(0,'#FFE798');gold.addColorStop(.55,'#FFBF56');gold.addColorStop(1,'#B85F27')
        ctx.strokeStyle='#412119';ctx.lineWidth=6
        ctx.fillStyle=gold;ctx.beginPath();ctx.ellipse(0,0,46,45,0,0,2*Math.PI);ctx.stroke();ctx.fill()
        ctx.strokeStyle='#813F21';ctx.lineWidth=1.8;ctx.beginPath();ctx.arc(0,0,40.5,0,2*Math.PI);ctx.stroke()
        ctx.fillStyle='#34211E';ctx.font='bold 58px KaiTi, SimSun, "Microsoft YaHei"';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('蒙',0,2)
        ctx.restore();ctx.fillStyle='rgba(15,28,36,.32)';ctx.fillRect(0,0,c.width,c.height)}
      return {src:[img.width,img.height],jpg:c.toDataURL('image/jpeg',.86).split(',')[1],png:c.toDataURL().split(',')[1]}
   },['data:image/png;base64,'+fs.readFileSync(file+(id!=='story_intro'?'_final.png':'_source.png')).toString('base64'),id==='victory',id==='menu'])
   if(id!=='story_intro')fs.writeFileSync(file+'_bg.png',Buffer.from(data.png,'base64'))
   const buf=Buffer.from(data.jpg,'base64')
   if(buf.length>900000)throw Error('size '+buf.length)
   fs.writeFileSync(id==='story_intro'?file+'.jpg':'public/assets/art/keyart/'+id+'_bg.jpg',buf)
   console.log(id,data.src,buf.length)
 }
}finally{await browser.close()}



