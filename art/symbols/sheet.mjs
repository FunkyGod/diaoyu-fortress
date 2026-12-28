import fs from 'node:fs'
import {chromium} from 'playwright-core'
const [w,h,cols,out,...imgs]=process.argv.slice(2)
const b=await chromium.launch({channel:'chrome',headless:true})
try{
const page=await b.newPage()
const data=await page.evaluate(async({imgs,w,h,cols})=>{
const c=document.createElement('canvas');c.width=w*cols;c.height=h*Math.ceil(imgs.length/cols)
const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.fillStyle='#183C42';ctx.fillRect(0,0,c.width,c.height)
for(let [idx,url] of imgs.entries()){
const img=new Image();img.src=url;await img.decode();ctx.drawImage(img,idx%cols*w,Math.floor(idx/cols)*h,w,h)}
return c.toDataURL().split(',')[1]
},{imgs:imgs.map(n=>'data:image/'+(n.endsWith('.webp')?'webp':'png')+';base64,'+fs.readFileSync(n).toString('base64')),w:+w,h:+h,cols:+cols})
fs.writeFileSync(out,Buffer.from(data,'base64'))
}finally{await b.close()}
