// Attach glTF animation tracks to Sculta's existing pivot groups.
import fs from 'node:fs'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {Vector3, AnimationMixer, Box3} from 'three'
import assert from 'node:assert/strict'
const report={}
for(const id of ['ram','drum']){
 const b=fs.readFileSync('art/models/'+id+'/model.glb')
 const n=b.readUInt32LE(12), g=JSON.parse(b.subarray(20,20+n))
 const data=[b.subarray(28+n)]
 const size=()=>data.reduce((sum,d)=>sum+d.length,0)
 const N=48,duration=id==='ram'?1.6:1.2
 function accessor(values,type,extrema=false){
    const d=Buffer.from(new Float32Array(values.flat()).buffer)
    const bufferView=g.bufferViews.push({buffer:0,byteOffset:size(),byteLength:d.length})-1
    data.push(d)
    return g.accessors.push({bufferView,componentType:5126,count:values.length,type,...(extrema?{min:[0],max:[duration]}:{})})-1
 }
 const steps=Array.from({length:N+1},(_,i)=>i/N)
 const times=accessor(steps.map(t=>t*duration),'SCALAR',true)
 const clip={name:id==='ram'?'Charge':'Beat',samplers:[],channels:[]}
 const track=(name,path,fn)=>{
    const node=g.nodes.findIndex(o=>o.name===name)
    assert(node>=0)
    const output=accessor(steps.map(fn),path==='rotation'?'VEC4':'VEC3')
    const sampler=clip.samplers.push({input:times,output,interpolation:'LINEAR'})-1
    clip.channels.push({sampler,target:{node,path}})
 }
 if(id==='ram'){
    for (const suffix of ['LF','RF','LB','RB'])track('Wheel'+suffix,'rotation',t=>[Math.sin(Math.PI*t),0,0,Math.cos(Math.PI*t)])
    track('Head','translation',t=>[0,0,.165*Math.exp(-Math.pow((t-.63)/.084,2))-.035*Math.sin(t*Math.PI)**4])
 }else{
    const strike=Math.atan2(.23,.39)+Math.asin(.04/Math.hypot(.23,.39))
    for(const side of [-1,1])track('Mallet'+(side===-1?'L':'R'),'rotation',t=>{
       const f=Math.cos(Math.PI*(t-(side===-1?.25:.75)))**8
       const a=(f*(strike+.14)-.14)*side
       return [0,0,Math.sin(a/2),Math.cos(a/2)]
    })
 }
 g.animations=[clip]
 g.buffers[0].byteLength=size()
 let str=JSON.stringify(g);str+=' '.repeat((4-Buffer.byteLength(str)%4)%4)
 const buf=Buffer.from(str)
 const write=n=>{let out=Buffer.alloc(4);out.writeUInt32LE(n);return out}
 const bin=Buffer.concat([b.subarray(0,8),write(28+buf.length+size()),write(buf.length),Buffer.from('JSON'),buf,write(size()),Buffer.from('BIN\0'),...data])
 const gltf=await new GLTFLoader().parseAsync(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length),'')
 const scene=gltf.scene,mixer=new AnimationMixer(scene)
 mixer.clipAction(gltf.animations[0]).play()
 let min=20,max=-20,span=0
 for(let i=0;i<=N;i++){
    mixer.setTime(i/N*duration);scene.updateMatrixWorld(true)
    if(id==='drum')for(let name of ['tipL','tipR']){
       const height=new Box3().setFromObject(scene.getObjectByName(name),true).min.y
       min=Math.min(min,height);max=Math.max(max,height)
    }else{
       span=Math.max(span,scene.getObjectByName('Head').position.z)
       const height=new Box3().setFromObject(scene,true).min.y
       min=Math.min(min,height);max=Math.max(max,height)
    }
 }
 if(id==='drum')assert(Math.abs(min-.97)<.002 && max>1.20)
 else assert(Math.abs(min)<.003&&Math.abs(max)<.003&&span>.12)
 report[id]={clip:clip.name,tracks:clip.channels.length,duration,min,max,span}
 fs.writeFileSync('public/assets/models/'+id+'.glb',bin)
 fs.copyFileSync('art/models/'+id+'/preview.png','public/assets/models/'+id+'.png')
}
fs.copyFileSync('art/models/Maiya_mobile.png','public/assets/models/maiya.png')
console.log(report);fs.writeFileSync('art/models/checks.json',JSON.stringify(report,null,2))

