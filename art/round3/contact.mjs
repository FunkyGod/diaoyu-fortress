import {AnimationMixer,Vector3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const result={}
for(const key of ['rider_light','drummer','heavy']){
 const bytes=fs.readFileSync('public/assets/models/'+key+'.glb')
 const {scene,animations}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
 const bone=n=>{const b=scene.getObjectByName(n);assert(b,n);return b}
 const mixer=new AnimationMixer(scene)
 const fromRest=(name,offset)=>{const b=bone(name);return ()=>b.localToWorld(offset.clone())}
 const world=n=>bone(n).getWorldPosition(new Vector3())
 const head=key==='rider_light'?fromRest('Head',bone('Head').worldToLocal(new Vector3(0,1.535,.724))):null
 scene.updateMatrixWorld(true);const local=(name,x,y,z)=>bone(name).worldToLocal(new Vector3(x,y,z));const hitsLocal=key==='drummer'?[-1,1].map(s=>local('Hand'+s,.212*s,.663,.64)):null;const forward=key==='rider_light'?new Vector3(0,0,1).transformDirection(bone('Lance').matrixWorld.clone().invert()):null;const report=result[key]={}
 for(const clip of animations){
  const action=mixer.clipAction(clip);action.reset().play()
  let clearance=1e5,stroke=-1e5,minTip=1e5,err=0,first
  const hits=[1e5,1e5]
  for(let i=0;i<=Math.round(clip.duration*60);i++){
   mixer.setTime(i/60);scene.updateMatrixWorld(true)
   if(key==='rider_light'){
    const p=head(),lance=bone('Lance')
    const d=forward.clone().transformDirection(lance.matrixWorld)
    const start=world('Lance')
    const t=Math.max(-.68,Math.min(1.62,p.clone().sub(start).dot(d)))
    clearance=Math.min(clearance,start.clone().addScaledVector(d,t).distanceTo(p)-.57-.047)
    const tip=start.clone().addScaledVector(d,1.62)
    stroke=Math.max(stroke,tip.z);minTip=Math.min(minTip,tip.z)
   }else if(key==='drummer'&&clip.name==='Beat'){
    for(const [idx,s] of [-1,1].entries()){
      const point=bone('Hand'+s).localToWorld(hitsLocal[idx].clone())
      const y=point.y-.09-.573
      hits[idx]=Math.min(hits[idx],y)
    }
   }else if(key==='heavy'){
    const grip=bone('Bow').worldToLocal(world('Hand1'))
    first??=grip;err=Math.max(err,grip.distanceTo(first))
   }
  }
  mixer.stopAllAction()
  report[clip.name]=key==='rider_light'?{shaftClearance:clearance,tipRange:stroke-minTip}:key==='drummer'?{drumGap:clip.name==='Beat'?hits:null}:{gripError:err}
 }
}
console.log(JSON.stringify(result,null,2))
assert(result.rider_light.Attack.tipRange>.25&&Object.values(result.rider_light).every(c=>c.shaftClearance>0))
assert(result.drummer.Beat.drumGap.every(x=>Math.abs(x)<.001))
assert(result.heavy.Shoot.gripError<.001)
fs.writeFileSync('art/round3/contact.json',JSON.stringify(result,null,2))

