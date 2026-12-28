import fs from 'node:fs'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {Vector3,AnimationMixer,Box3,LoopOnce} from 'three'
import assert from 'node:assert/strict'
const checks={}
for(const [id,clips,part] of [
 ['rider_light',['Idle','Trot','Attack'],'Lance'],['heavy',['Idle','Shoot'],'Bolt'],['fire',['Idle','Throw'],'Pot'],['catapult',['Idle','Shoot'],'Stone'],['drummer',['Idle','Beat'],'Hand1']
]){
 const file='public/assets/models/'+id
 const png=fs.readFileSync(file+'.png')
 assert.equal(png.readUInt32BE(16),768);assert.equal(png.readUInt32BE(20),768)
 const b=fs.readFileSync(file+'.glb')
 const gltf=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'')
 const root=gltf.scene,mixer=new AnimationMixer(root)
 const rec=checks[id]={bytes:b.length,tris:0,bones:0,maxWeightError:0,skinned:0,clips:{}}
 root.traverse(o=>{
    if(o.isBone)rec.bones++
    if(!o.isMesh)return
    const geo=o.geometry;rec.tris+=(geo.index?.count??geo.attributes.position.count)/3
    assert(o.isSkinnedMesh)
    let wt=geo.attributes.skinWeight;rec.skinned+=wt.count
    for(let j=0;j<wt.count;j++){
        const a=[wt.getX(j),wt.getY(j),wt.getZ(j),wt.getW(j)]
        assert(a.every(w=>w>=0&&w<=1))
        rec.maxWeightError=Math.max(rec.maxWeightError,Math.abs(1-a.reduce((a,b)=>a+b)))
    }
 })
 assert(rec.bones>=12&&rec.maxWeightError<1e-5)
 assert.deepEqual(gltf.animations.map(c=>c.name).sort(),clips.sort())
 for(const c of gltf.animations){
   const action=mixer.clipAction(c)
   action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.reset().play()
   const N=Math.round(c.duration*30)
   let minY=10,maxY=-10,base,maxDisplacement=0,gap=0
   for(let i=0;i<=N;i++){
      mixer.setTime(i*c.duration/N)
      root.updateMatrixWorld(true)
      const bbox=new Box3().setFromObject(root,true)
      minY=Math.min(minY,bbox.min.y);maxY=Math.max(maxY,bbox.min.y)
      gap=Math.max(gap,Math.abs(bbox.min.y))
      const p=root.getObjectByName(part).getWorldPosition(new Vector3())
      if(!i)base=p
      maxDisplacement=Math.max(maxDisplacement,p.distanceTo(base))
   }
   const seam=Math.max(...c.tracks.map(t=>{const s=t.getValueSize();return Math.max(...Array.from(t.values.slice(0,s),(x,j)=>Math.abs(x-t.values[t.values.length-s+j]))) }))
   rec.clips[c.name]={duration:c.duration,samples:N+1,minY,maxY,seam,gap,part,maxDisplacement}
   assert(gap<.0001&&seam<.0001&&maxDisplacement>.001,JSON.stringify(rec))
   mixer.stopAllAction()
 }
 console.log(id,rec.tris,rec.bones,rec.maxWeightError,Object.entries(rec.clips).map(([name,o])=>[name,o.duration,o.gap,o.seam,o.maxDisplacement]))
}
fs.writeFileSync('art/round3/validation.json',JSON.stringify(checks,null,2))
