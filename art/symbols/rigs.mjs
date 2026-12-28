import fs from 'node:fs'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {Vector3,AnimationMixer,Box3,Matrix4} from 'three'
import assert from 'node:assert/strict'
const checks={}
for(const id of ['gate','whip_flag','crossbowman']){
 const target='public/assets/models/'+id+'.glb'
 const src='art/symbols/'+id+'/'
 const sculta=id!=='crossbowman'
 const b=fs.readFileSync(sculta?src+'model.glb':target)
 const n=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+n))
 let rec=checks[id]={}
 let bin=b
 if(sculta){
   const parts=Object.values(JSON.parse(fs.readFileSync(src+'report.json')).observation.parts)
   rec.closed=parts.filter(p=>p.watertight && !p.non_manifold_edges&&!p.boundary_edges&&!p.nan_verts).length
   assert.equal(rec.closed,parts.length)
   const data=[b.subarray(n+28)]
   const bytes=()=>data.reduce((sum,d)=>sum+d.length,0)
   const N=60,duration=id==='gate'?2.4:2
   function accessor(vals,type,limit=false){
      let d=Buffer.from(new Float32Array(vals.flat()).buffer)
      let bufferView=g.bufferViews.push({buffer:0,byteOffset:bytes(),byteLength:d.length})-1;data.push(d)
      return g.accessors.push({bufferView,componentType:5126,count:vals.length,type,...(limit?{min:[0],max:[duration]}:{})})-1
   }
   const steps=Array.from({length:N+1},(_,j)=>j/N)
   const input=accessor(steps.map(t=>t*duration),'SCALAR',true)
   let clip={name:id==='gate'?'FlagWave':'Wave',samplers:[],channels:[]}
   const track=(name,angle,axis='y')=>{
     const node=g.nodes.findIndex(o=>o.name===name)
     assert(node>=0)
     const output=accessor(steps.map(t=>{
       let a=angle(t*2*Math.PI)/2
       return [0,axis==='y'?Math.sin(a):0,axis==='z'?Math.sin(a):0,Math.cos(a)]
     }),'VEC4')
     const sampler=clip.samplers.push({input,output,interpolation:'LINEAR'})-1
     clip.channels.push({sampler,target:{node,path:'rotation'}})
   }
   track(id==='gate'?'Pennant':'Banner',x=>.215*Math.sin(x)+.061*Math.sin(2*x))
   if(id==='gate')for(const [i,name] of ['LanternA','LanternB'].entries())track(name,a=>.105*Math.sin(a-.4-i*.3),'z')
   g.animations=[clip]
   g.buffers[0].byteLength=bytes()
   let str=JSON.stringify(g);str+=' '.repeat((4-Buffer.byteLength(str)%4)%4)
   const json=Buffer.from(str),word=num=>{let s=Buffer.alloc(4);s.writeUInt32LE(num);return s}
   bin=Buffer.concat([b.subarray(0,8),word(28+json.length+bytes()),word(json.length),Buffer.from('JSON'),json,word(bytes()),Buffer.from('BIN\0'),...data])
 }
 const gltf=await new GLTFLoader().parseAsync(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length),'')
 const root=gltf.scene,mixer=new AnimationMixer(root)
 rec.tris=0;rec.bones=0;rec.maxWeightError=0;rec.skinned=0;rec.mixed=0
 const nodes=[]
 root.traverse(o=>{
    if(o.isBone)rec.bones++
    if(o.isMesh||o.isBone||o.isGroup)nodes.push(o)
    if(!o.isMesh)return
    const geo=o.geometry;rec.tris+=(geo.index?.count??geo.attributes.position.count)/3
    if(o.isSkinnedMesh){
      let wt=geo.attributes.skinWeight;rec.skinned+=wt.count
      for(let j=0;j<wt.count;j++){
        const a=[wt.getX(j),wt.getY(j),wt.getZ(j),wt.getW(j)]
        if(a.filter(v=>v>.001).length>1)rec.mixed++
        rec.maxWeightError=Math.max(rec.maxWeightError,Math.abs(1-a.reduce((a,b)=>a+b)))
      }
    }
 })
 if(!sculta){
    assert(rec.bones>=12&&rec.maxWeightError<1e-5&&rec.mixed>20)
    assert.deepEqual(gltf.animations.map(c=>c.name).sort(),['Idle','Shoot'])
 }
 rec.clips={}
 for(const c of gltf.animations){
   const action=mixer.clipAction(c)
   action.reset().play()
   const N=Math.round(c.duration*30)
   let maxGap=0,steady=0,base,delta=0,minY=10,maxY=-10,minHand=10,maxHand=0
   for(let i=0;i<=N;i++){
      mixer.setTime(Math.min(i/30,c.duration-.000001))
      root.updateMatrixWorld(true)
      const bbox=new Box3().setFromObject(root,true)
      minY=Math.min(minY,bbox.min.y);maxY=Math.max(maxY,bbox.max.y)
      assert(Math.abs(bbox.min.y)<1e-4)
      if(!sculta){
         const hand=root.getObjectByName('Hand1'),bow=root.getObjectByName('Bow')
         const vec=hand.getWorldPosition(new Vector3())
         minHand=Math.min(minHand,vec.y);maxHand=Math.max(maxHand,vec.y)
         const loc=bow.worldToLocal(vec)
         if(!i)steady=loc
         maxGap=Math.max(maxGap,steady.distanceTo(loc))
      }
      let arr=nodes.flatMap(o=>o.matrixWorld.toArray())
      if(!i)base=arr
      else delta=Math.max(delta,...arr.map((v,k)=>Math.abs(v-base[k])))
   }
   assert(delta>.01&&maxGap<.001)
   const seam=Math.max(...c.tracks.map(t=>{const s=t.getValueSize();return Math.max(...Array.from(t.values.slice(0,s),(x,j)=>Math.abs(x-t.values[t.values.length-s+j]))) }))
   assert(seam<.0001,id+' seam '+seam)
   rec.clips[c.name]={duration:c.duration,samples:N+1,minY,maxY,seam,delta,...(!sculta?{handToStockError:maxGap,handLift:maxHand-minHand}:{})}
   mixer.stopAllAction()
 }
 if(sculta)fs.writeFileSync(target,bin)
 console.log(id,rec)
}
fs.writeFileSync('art/symbols/validation.json',JSON.stringify(checks,null,2))

