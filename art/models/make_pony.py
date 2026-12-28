"""Maiya, rigged pony. Blender 4.2 LTS / --python make_pony.py -- [preview|full|movie]."""
import bpy as B, math, sys, os, bmesh
from mathutils import Vector as V, Matrix, Quaternion
from math import sin,cos,pi,sqrt,atan2
os.chdir(os.path.dirname(os.path.abspath(__file__)))
mode = sys.argv[-1]
B.ops.wm.read_factory_settings(use_empty=True)
scene=B.context.scene
scene.render.fps=30
scene.unit_settings.system='METRIC'
TAU=pi*2
X,Y,Z=V((1,0,0)),V((0,1,0)),V((0,0,1))
def lin(h):
    return [((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4]]
mats=[]
def color(name,h,r=.48,metal=0):
    m=B.data.materials.new(name);m.use_nodes=True
    m.diffuse_color=(*lin(h),1)
    shader=m.node_tree.nodes.get("Principled BSDF")
    for param,v in [('Base Color',m.diffuse_color),('Roughness',r),('Metallic',metal)]:
        shader.inputs[param].default_value=v
    if name=='Spark':
        shader.inputs['Emission Color'].default_value=(1,1,1,1)
        shader.inputs['Emission Strength'].default_value=.65
    mats.append(m)
    return len(mats)-1
verts=[];faces=[];indices=[];weights={}
bone='Body'
bones={'Root':(None,(0,0,0)),'Body':('Root',(0,0,.75))}
def put(p,b=None):
    i=len(verts);verts.append(p)
    b=b or bone
    if callable(b):b=b(V(p))
    for k,w in ({b:1} if type(b)==str else b).items():
        if w>0.00001:weights.setdefault(k,[]).append((i,w))
    return i
def face(ids,c):
    faces.append(ids);indices.append(c)
def rings(seq,c,close=False,cap=True):
    if cap and not close:face(list(reversed(seq[0])),c);face(seq[-1],c)
    for i in range(len(seq)-1+int(close)):
        a,b=seq[i],seq[(i+1)%len(seq)]
        for j in range(len(a)):
            face((a[j-1],a[j],b[j],b[j-1]),c(i,j) if callable(c) else c)
mobile=mode=='mobile'
def ball(center,r,c,n=20,k=12,axes=None,warp=None):
    if mobile:n=max(6,n//2);k=max(4,k//2)
    axes=axes or (X,Y,Z);seq=[]
    for j in range(k+1):
        a=pi*(j/k-.5)*.999
        row=[]
        for i in range(n):
            l=TAU*i/n
            p=(cos(a)*cos(l),cos(a)*sin(l),sin(a))
            if warp:p=warp(*p)
            row.append(put(V(center)+sum((ax*v*s for ax,v,s in zip(axes,p,r)),V())))
        seq.append(row)
    rings(seq,c)
def sample(seq,steps=3,cyclic=False):
    L=len(seq)
    for i in range(L-1+int(cyclic)):
        a,b,c,d=[seq[t%L if cyclic else min(max(t,0),L-1)] for t in [i-1,i,i+1,i+2]]
        for j in range(steps):
            t=j/steps
            yield tuple(v+0.5*t*(w-u+t*(2*u-5*v+4*w-x+t*(3*v-u-3*w+x))) for u,v,w,x in zip(a,b,c,d))
    if not cyclic: yield seq[-1]
def tube(path,c,r=None,axis=X,n=10,steps=3,loop=False):
    if mobile:n=max(4,n//2);steps=max(1,steps//2)
    seq=[];pts=list(sample(path,steps,loop)) if steps>1 else path
    for i,p in enumerate(pts):
        d=V(pts[(i+1)%len(pts) if loop else min(i+1,len(pts)-1)][:3])-V(pts[i-1 if i>0 or loop else 0][:3])
        v=d.cross(axis).normalized();u=v.cross(d).normalized()
        if not len(seq):prev=u
        if u.dot(prev)<0:u=-u;v=-v
        prev=u
        rx=r if r else p[3];ry=r if r else (p[4] if len(p)>4 else p[3])
        seq.append([put(V(p[:3])+u*rx*cos(TAU*j/n)+v*ry*sin(TAU*j/n)) for j in range(n)])
    rings(seq,c,loop)
def hoop(center,u,v,r,c,n=36,k=8):
    tube([V(center)+V(u)*cos(TAU*j/n)+V(v)*sin(TAU*j/n) for j in range(n)],c,r,axis=V(u).cross(V(v)).normalized(),n=k,steps=1,loop=True)
def loft(points,c,n=20,steps=3):
    if mobile:n=max(6,n//2);steps=max(1,steps//2)
    rings([[put((x+rx*cos(TAU*i/n),y+ry*sin(TAU*i/n),z)) for i in range(n)] for x,y,z,rx,ry in sample(points,steps)],c)
def line(points,r,c,axis=X):
    tube(points,c,r,axis,7,3)
def setbone(name,parent=None,p=None):
    global bone
    if parent:bones[name]=(parent,p)
    bone=name


coat=color('Honey','EAA15E',.63); amber=color('Ochre','D27E40'); cream=color('Socks','FFF1DB',.65)
pink=color('Inner Ear','F38377');rose=color('Cheeks','FF9882'); nose=color('Nostrils','AC5944');lip=color('Smile','733626')
chest=color('Mane','7B3824');dark=color('Mane shadow','59261C');milk=color('Mane copper','98472A');high=color('Mane silk','B75E37')
lash=color('Lashes','291513');white=color('Porcelain','FFFAF0',.21);pupil=color('Pupil','1F1012',.145)
iris=color('Iris','783720',.24);honey=color('Iris amber','B0622C',.215);glint=color('Spark','FFFEF4',.17)
hoof=color('Hoof','55342B',.38);sole=color('Sole','3B2521'); leather=color('Seat','803D27',.42); edge=color('Welt','4D231D')
brass=color('Brass','F6AF3A',.27,.72); trim=color('Gold trim','F1AE43',.5,.15); teal=color('Jade','148385',.68)
ocean=color('Ocean','105B61',.7);sea=color('Turquoise','32A09A',.7);sew=color('Waxed thread','FFE09C');bis=color('Biscuit','FFE3BE')
sign=[-1,1]
ball((0,.07,.747),(.411,.733,.411),coat,36,20)
loft([(0,-.36,.58,.16,.19),(0,-.415,.83,.337,.323),(0,-.48,1.113,.291,.293),(0,-.56,1.44,.306,.267)],coat,28)
setbone('Head','Body',(0,-.50,1.22))
C=V((0,-.724,1.535));R=(.548,.57,.538)
ball(C,R,coat,48,32,warp=lambda x,y,z:(x*(1-.125*z),y,z))
def fy(x,z):
    f=(z-C.z)/R[2]
    return C.y-R[1]*sqrt(max(.001,1-(x/(R[0]*(1-.125*f)))**2-f*f))
ball((0,-1.08,1.318),(.412,.343,.243),cream,44,24)
def mouth(x,z):
    return -1.08-.343*sqrt(max(.001,1-(x/.412)**2-((z-1.318)/.243)**2))
tube([(x,mouth(x,z)-.003,z,r) for x,z,r in [(-.125,1.357,.002),(-.10,1.331,.007),(0,1.31,.009),(.10,1.331,.007),(.125,1.357,.002)]],lip,axis=Z)
# Curved forehead marking.
mark=[]
for i in range(13):
    z=1.72+i*.016;w=.002+.069*(1-abs(i/6-1))
    mark.append([put((x,fy(x,z)-.003,z)) for x in (w*j/4 for j in range(-4,5))])
for a,b in zip(mark,mark[1:]):
    for j in range(8):face((a[j],a[j+1],b[j+1],b[j]),white)
for s in sign:
    ball((s*.11,mouth(.11,1.423)+.004,1.423),(.029,.008,.014),nose,16,8,axes=(V((.91,s*.23,-s*.36)),V((-.22*s,.96,-.2)),V((.28*s,.37,.87))))
    norm=V((s*.575,-.818,.02)).normalized();U=V((.818,s*.575,0));P=V((s*.323,fy(.323,1.568),1.568))
    def oval(x,y,z,a,b,c,m,n=22,k=14):
        ball(P+s*x*U+y*norm+z*Z,(a,b,c),m,n,k,(U,norm,Z))
    def blush(x,z,dist):
        return (s*x,fy(x,z)-dist,z)
    q=[]
    for j in range(1,7):
        q.append([put(blush(.405+.076*j/6*cos(TAU*i/24),1.411+.051*j/6*sin(TAU*i/24),.003)) for i in range(24)])
    rings(q,rose,cap=False)
    face(q[0],rose)
    for x in [.406,.432]:ball(blush(x,1.417,.006),(.006,.006,.004),cream,9,5)
    def pos(x,y,z):return tuple(P+s*x*U+y*norm+z*Z)
    setbone('Blink'+str(s),'Head',P)
    oval(.002,-.023,.010,.146,.050,.162,lash,40,24)
    oval(.002,-.010,-.006,.135,.051,.152,white,40,24)
    oval(-.019,.017,.0,.108,.034,.137,iris,36,20)
    oval(-.019,.026,-.045,.093,.029,.087,honey)
    oval(-.020,.037,.017,.086,.028,.106,pupil,36,18)
    oval(-.058,.060,.075,.028,.008,.029,glint,16,8)
    oval(.018,.054,-.051,.011,.005,.010,glint,12,8)
    for z in [.044,.087]:
        tube([(*pos(.108,.002,z),.012),(*pos(.153,-.010,z+.008),.009),(*pos(.182,-.024,z+.037),.001)],lash,axis=Z,n=7)
    setbone('Head')
    tube([(s*x,fy(x,z)-.006,z,r) for x,z,r in [(.195,1.805,.003),(.253,1.827,.016),(.306,1.818,.013),(.336,1.794,.001)]],chest,n=9,axis=Z)
    setbone('Ear'+str(s),'Head',(s*.36,-.66,1.895))
    ear=[(.349,-.648,1.843,.072,.078),(.419,-.627,1.983,.132,.117),(.474,-.610,2.124,.100,.094),(.507,-.59,2.255,.018,.022),(.504,-.59,2.262,.004,.006)]
    loft([(s*x,y,z,r,t) for x,y,z,r,t in ear],coat,24,4)
    loft([(s*x,y,z,r,t) for x,y,z,r,t in [(.408,-.723,1.942,.02,.02),(.443,-.728,2.02,.081,.029),(.481,-.69,2.126,.064,.024),(.502,-.638,2.212,.006,.007)]],pink,20)
# Curved tapered locks with raised strands.
def lock(pts,c,axis=X,wisp=True):
    tube(pts,c,axis=axis,n=14,steps=4)
    if mobile or not wisp:return
    pts=list(sample(pts,4))
    for f,col in [(.34,high if c==milk else milk),(.60,milk if c==milk else chest)]:
        out=[]
        for i in range(1,len(pts)-1):
            x,y,z,a,b=pts[i]
            tangent=V(pts[i+1][:3])-V(pts[i-1][:3]);v=tangent.cross(axis).normalized();u=v.cross(tangent).normalized()
            q=V((x,y,z))+u*a*f+v*b*sqrt(1-f*f)*.985
            out.append((*q,max(.0003,.006*sin(i*pi/(len(pts)-2)))))
        tube(out,col,axis=axis,n=5,steps=1)
setbone('Head')
ball((0,-.568,1.96),(.38,.371,.173),chest,28,12)
for s in sign:
    for j in range(4):
        h=1.96-j*.176
        q=.412-.050*j+.046*cos(j*2.64)
        lock([(s*.12,-q-.22,h+.133,.115,.09),(s*.364,-q-.08,h+.054,.213,.135),(s*.485,-q+.031,h-.089,.154,.135),(s*(.514+.043*sin(j*2)),-q+.179,h-.137-.055*sin(j*2),.083,.065),(s*(.534+.032*j),-q+.32,h-.053-.047*cos(j*2),.003,.004)], [chest,milk,chest,dark][j],axis=V((0,0,s)))
    lock([(s*.34,-.65,1.889,.094,.086),(s*.5,-.689,1.762,.142,.1),(s*.527,-.617,1.624,.091,.08),(s*.591,-.47,1.585,.044,.034),(s*.606,-.401,1.661,.002,.002)],chest,V((0,-s,0)))
    lock([(s*.389,-.443,1.718,.12,.12),(s*.498,-.430,1.459,.149,.119),(s*.5,-.559,1.237,.104,.099),(s*.452,-.646,1.148,.054,.045),(s*.409,-.72,1.169,.004,.004)],milk,V((0,-s,0)))
setbone('Fringe','Head',(0,-.86,2))
lock([(.014,-.721,2.015,.11,.104),(.206,-.97,1.989,.108,.102),(.407,-1.007,1.833,.077,.08),(.534,-.929,1.801,.045,.046),(.607,-.89,1.877,.002,.002)],chest,Z)
lock([(-.02,-.64,2.047,.108,.08),(-.173,-.808,2.052,.166,.117),(-.352,-.975,1.941,.155,.13),(-.463,-.989,1.815,.096,.09),(-.604,-.913,1.792,.048,.048),(-.674,-.876,1.861,.002,.002)],chest,-Z)
lock([(.073,-.696,2.007,.094,.07),(.059,-.858,2.094,.137,.12),(-.068,-1.038,2.003,.134,.094),(-.223,-1.162,1.916,.093,.077),(-.385,-1.181,1.904,.049,.042),(-.501,-1.125,1.938,.002,.002)],milk,X)
lock([(.016,-.92,2.085,.071,.07),(-.053,-1.083,2.008,.067,.063),(-.092,-1.183,1.907,.048,.044),(-.174,-1.235,1.838,.002,.002)],chest,X)
lock([(.029,-.83,2.079,.06,.061),(.029,-.749,2.165,.044,.043),(-.067,-.655,2.202,.002,.002)],milk,X,False)
setbone('Tail','Body',(0,.687,.945))
tail=[(0,.652,.908,.068,.068),(0,.906,1.108,.162,.169),(0,1.173,1.102,.213,.198),(0,1.327,.916,.182,.188),(0,1.344,.75,.126,.118),(0,1.433,.637,.067,.059),(0,1.553,.654,.002,.002)]
lock(tail,chest,-X)
for s in sign:
    lock([(s*.05,.756,.962,.056,.063),(s*.114,.987,1.177,.113,.112),(s*.143,1.223,1.153,.145,.139),(s*.152,1.433,.99,.084,.079),(s*.16,1.557,.976,.052,.057),(s*.176,1.642,1.037,.004,.005)],milk,-X)
lock([(0,.784,.994,.065,.074),(0,1.007,1.233,.125,.102),(0,1.259,1.251,.075,.065),(0,1.436,1.177,.002,.002)],chest,-X)


setbone('Body')
# Triangular scarf, lower edge and saddle stitch
def scarf(t,f):
    drop=max(0,1-abs(t)/1.62)**1.75
    rad=.324+.036*(1-f)+.014*sin(3.1*pi*f)
    return V((rad*sin(t),-.458-.05*f-rad*cos(t),.953+.143*f-.29*drop*(1-f)+.041*(1-cos(t))))
seq=[[put(scarf(-pi+TAU*i/64,j/12)) for i in range(64)] for j in range(13)]
rings(seq,teal,cap=False)
for f,r,c in [(1,.022,teal),(.61,.012,sea),(0,.009,ocean)]:
    tube([scarf(-pi+TAU*i/64,f) for i in range(64)],c,r,Z,n=8,steps=1,loop=True)
for j in range(-18,18) if not mobile else []:
    t=j*.096
    line([scarf(a,.08)+V((sin(a),-cos(a),0))*.002 for a in [t,t+.052]],.0025,sew,Z)
setbone('Bell','Body',(0,-.876,.93))
line([(-.067,-.817,.934),(0,-.892,.925),(.067,-.817,.934)],.012,brass,Z)
hoop((0,-.886,.912),X*.035,Z*.041,.009,brass,20)
ball((0,-.912,.816),(.085,.085,.084),brass,24)
hoop((0,-.912,.793),X*.083,Y*.083,.007,brass,26)
ball((0,-.989,.78),(.011,.005,.012),edge,10,6)
line([(0,-.988,.78),(0,-.967,.754),(0,-.932,.735)],.004,edge)
setbone('Body')
# Bespoke curved saddle panels.
def pad(t,v,w,u,offset):
    y=.154+v*u*(1-.115*t**8)
    a=w*t
    radius=.411*sqrt(1-((y-.07)/.765)**2)+offset
    return V((sin(a)*radius,y,.747+cos(a)*radius+.055*v**4*max(0,cos(a))))
for w,u,h,c,br in [(1.67,.325,.026,teal,trim),(1.26,.251,.061,leather,edge),(.87,.293,.1,leather,edge)]:
    def P(t,v):return pad(t,v,w,u,h)
    grid=[[put(P(i/16,j/10)) for i in range(-16,17)] for j in range(-10,11)]
    for a,b in zip(grid,grid[1:]):
        for j in range(32):face((a[j],a[j+1],b[j+1],b[j]),c)
    for s in sign:
        line([P(s,j/10) for j in range(-10,11)],.019,br)
        line([P(i/16,s) for i in range(-16,17)],.019,br,Y)
        for j in range(-6,6) if not mobile else []:
            line([pad(s*.95,q/6,w,u,h+.006) for q in [j,j+.58]],.0029,sew,Z)
        if w==1.67:
            for i,r in [(.636,1),(.335,.46)]:
                path=[pad(s*t,v,w,u,h+.007) for t,v in [(.814-.103*r,i),(.814,i+.155*r),(.814+.103*r,i),(.814,i-.155*r)]]
                tube(path,trim,.010*r,X,6,1,True)
        if w==.87:ball(P(s,-.678),(.035,.033,.031),brass,12,8)
for s in sign:
    def girth(t,y,r):
        return V((s*sin(t)*r,y,.747+cos(t)*r))
    path=[(*girth(a,.032,r),.054,.022) for a,r in [(.64,.480),(.97,.497),(1.36,.477),(1.59,.467),(1.92,.438),(2.3,.419),(2.91,.416),(pi,.416)]]
    tube(path,leather,axis=Y,n=12)
    for t in [1.13,1.32,1.88]:
        ball(girth(t,.032,.507 if t<1.2 else .495 if t<1.35 else .461),(.008,.009,.013),edge,10,6)
    tube([(s*.488,.032+y,.721+z) for y,z in [(-.052,.066),(.052,.066),(.068,.051),(.068,-.051),(.052,-.066),(-.052,-.066),(-.068,-.051),(-.068,.051)]],brass,.011,X,8,3,True)
    line([(s*.492,.032,.79),(s*.498,.032,.756)],.008,brass)
legs=[]
for front in [True,False]:
    for s in sign:
        x=s*.225;y=-.375 if front else .469
        label=('Fore' if front else 'Hind')+('.L' if s==1 else '.R')
        hip=V((x,y,.756));knee=V((x,y+(-.056 if front else .078),.416));ankle=V((x,y,.14))
        A=label;K='Joint.'+label;H='Foot.'+label
        legs.append((A,K,H,hip,knee,ankle,front,s))
        setbone(A,'Body',hip);setbone(K,A,knee);setbone(H,K,ankle)
        def skin(p):
            f=max(0,min(1,(p.z-.329)/.184));g=max(0,min(1,(p.z-.106)/.094))
            return {A:f,K:g-f,H:1-g}
        setbone(skin)
        d=knee.y-y
        loft([(x,y+.50*d,.310,.122,.127),(x,y+.74*d,.365,.123,.129),(x,y+d,.416,.124,.133),(x,y+.53*d,.566,.162 if front else .171,.163 if front else .195),(x,y,.717,.169,.177 if front else .199),(x,y,.856,.126,.143),(x,y,.91,.04,.046)],coat,20)
        loft([(x,y-.013,.108,.126,.137),(x,y,.174,.136,.148),(x,y+.31*d,.258,.123,.13),(x,y+.50*d,.310,.122,.127)],cream,20)
        setbone(H)
        loft([(x,y-.022,.0,.119,.136),(x,y-.022,.01,.129,.145),(x,y-.022,.043,.13,.145),(x,y-.01,.13,.12,.133),(x,y,.155,.108,.122)],hoof,24,1)
# Bind as a single skinned mesh.
mesh=B.data.meshes.new('Maiya')
mesh.from_pydata(verts,[],faces)
for m in mats:mesh.materials.append(m)
for f,i in zip(mesh.polygons,indices):f.material_index=i;f.use_smooth=True
bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]);bm.to_mesh(mesh);bm.free()
obj=B.data.objects.new('Maiya',mesh);scene.collection.objects.link(obj)
arm=B.data.armatures.new('Skeleton');rig=B.data.objects.new('MaiyaRig',arm);scene.collection.objects.link(rig)
B.context.view_layer.objects.active=rig
B.ops.object.mode_set(mode='EDIT')
for name,(parent,p) in bones.items():
    b=arm.edit_bones.new(name);b.head=p;b.tail=V(p)+Y*.085
    if parent:b.parent=arm.edit_bones[parent]
B.ops.object.mode_set(mode='OBJECT')
obj.parent=rig;mod=obj.modifiers.new('Skin','ARMATURE');mod.object=rig
for name,rows in weights.items():
    vg=obj.vertex_groups.new(name=name)
    vg.add([i for i,w in rows if w>=.999999],1,'REPLACE')
    for i,w in rows:
        if w<.999999:vg.add([i],w,'REPLACE')
print('GEOMETRY',len(mesh.vertices),len(mesh.polygons),flush=True)


scene.world=B.data.worlds.new("Softbox")
scene.world.use_nodes=True;scene.world.node_tree.nodes["Background"].inputs["Color"].default_value=(1,.91,.8,1)
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value=.63
scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True
scene.cycles.max_bounces=4
try:
    pref=B.context.preferences.addons['cycles'].preferences; pref.compute_device_type='OPTIX';pref.get_devices()
    for d in pref.devices:d.use=d.type=='OPTIX'
    if any(d.use for d in pref.devices):scene.cycles.device='GPU'
except Exception:pass
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
B.ops.object.camera_add()
cam=B.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=3.14;scene.camera=cam
def aim(o,p):o.rotation_euler=(V(p)-o.location).to_track_quat('-Z','Y').to_euler()
def stage(a,e=.16,scale=3.12):
    cam.location=(7*sin(a),-7*cos(a),1.11+7*e);aim(cam,(0,0,1.11));cam.data.ortho_scale=scale
stage(-.69)
def light(p,w,r,col):
    B.ops.object.light_add(type='AREA',location=p);o=B.context.object;o.data.energy=w;o.data.shape='DISK';o.data.size=r;o.data.color=col;aim(o,(0,0,1))
light((-3,-4,6),420,4,(1,.85,.72));light((2,-3,3),135,3,(1,.91,.86));light((2,2.7,4),730,3,(1,.79,.55))
B.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.001))
ground=B.context.object
ground.data.materials.append(mats[color('Backdrop','F4E3CF')])
gs=mats[-1].node_tree.nodes['Principled BSDF']
gs.inputs['Emission Color'].default_value=(1,.866,.65,1)
gs.inputs['Emission Strength'].default_value=.24
for mi,scale,strength in [(coat,155,.17),(chest,125,.13),(milk,130,.15),(teal,185,.24),(leather,165,.27),(cream,156,.15),(hoof,120,.075)]:
    nt=mats[mi].node_tree;n=nt.nodes;l=nt.links
    noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=scale
    noise.inputs['Detail'].default_value=2
    bump=n.new('ShaderNodeBump');bump.inputs['Distance'].default_value=.004;bump.inputs['Strength'].default_value=strength
    l.new(noise.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs['Normal'],n['Principled BSDF'].inputs['Normal'])

def render(name,w,h,samples):
    scene.render.resolution_x=w;scene.render.resolution_y=h
    scene.render.resolution_percentage=100
    scene.cycles.samples=samples
    scene.render.filepath=os.path.abspath(name)
    B.ops.render.render(write_still=True)
if mode=='preview':
    render('check.png',800,740,8)
    stage(-1.57,.085,3.56)
    render('side.png',750,560,6)


# Walk in place. Apply 0.60 m/s along -Y (glTF +Z) for contact in world space.
import json
from mathutils import Euler
pose=rig.pose.bones
rig.animation_data_create()
acts={}
checks={}
def animate(name,duration):
    act=B.data.actions.new(name)
    acts[name]=act;rig.animation_data.action=act
    worst=0;contacts=[];last={};reference={};seam=0;frames=[]
    for i in range(duration+1):
        frame=i+1;scene.frame_set(frame)
        t=i/duration;a=t*TAU
        trot=name=='Trot';walk=name in ('Walk','Trot');greet=name=='Hello';stride=.68 if trot else .6
        def move(n,r=(0,0,0),d=(0,0,0),scale=(1,1,1)):
            b=pose[n];b.location=d
            q=Euler(r).to_quaternion() if type(r)==tuple else r
            if b.rotation_quaternion.dot(q)<0:q.negate()
            b.rotation_quaternion=q;b.scale=scale
            for prop in ('rotation_quaternion','location','scale'):
                b.keyframe_insert(data_path=prop,frame=frame,group=n)
        def smooth(t):
            f=min(1,max(0,t));return f*f*(3-2*f)
        lift=smooth((t-.075)/.26)*smooth((.86-t)/.24) if greet else 0
        offset=V(((.008*sin(a) if walk else .048*lift),.027*lift,((-.039+.020*cos(2*a) if trot else -.036-.015*cos(2*a-.78)) if walk else -.009+.007*sin(a)-.009*lift)))
        move('Body',d=offset)
        move('Head',r=(.045*sin(2*a-.3) if walk else .021*sin(a-.4)-.107*lift+.029*lift*sin(a*4),.097*lift+.016*sin(a),-.16*lift+.023*cos(a)))
        move('Tail',r=(.062*sin(2*a)+.095*lift,0,.19*sin(a-.9)+.085*sin(2*a-.5)))
        move('Fringe',r=(.035*sin(2*a-1.2),.021*sin(a),0))
        move('Bell',r=(.113*sin(2*a-.86) if walk else .062*sin(a)+.075*lift*sin(3*a),.095*sin(a+.8),0))
        for s in sign:
            blink=(max(0,1-abs(t-.773)*23)**1.45 if not walk else 0)
            move('Blink'+str(s),scale=(1,1,1-.965*blink))
            move('Ear'+str(s),r=(.075*sin(a+s)+.069*sin(a*3+.6*s)*lift,.052*s*sin(a+.23*s),s*.11*sin(a)))
        for A,K,H,hip,knee,ankle,front,s in legs:
            goal=ankle.copy();tilt=0
            phase=(t+((0 if trot else .25) if front else .5)+(.5 if s>0 else 0))%1
            in_contact=True
            if walk:
                support=.5 if trot else .625
                if phase<=support:
                    goal.y+=stride*(phase-support/2)
                else:
                    in_contact=False
                    f=(phase-support)/(1-support)
                    goal.y+=stride*(support/2+f*(1-support)-f*f*(3-2*f))
                    goal.z+=((.205 if front else .178) if trot else (.147 if front else .124))*sin(pi*f)**2
                    tilt=.25*sin(TAU*f)*sin(pi*f)**2
            if greet and s==-1 and front:
                goal.y-=.197*lift;goal.z+=.226*lift
                tilt=.43*lift;in_contact=lift<.001
            # Analytic two-link IK, hinge towards the carpus on forelimbs and the hock behind.
            delta=goal-hip-offset
            a0=(knee-hip).length;b0=(ankle-knee).length
            assert abs(a0-b0)<delta.length<a0+b0,(i,A,delta.length,a0+b0)
            dist=(a0*a0-b0*b0+delta.length_squared)/(2*delta.length)
            pole=-Y if front else Y
            u=delta.normalized()
            p=u*dist+(pole-u*u.dot(pole)).normalized()*sqrt(max(0,a0*a0-dist*dist))
            r1=(knee-hip).rotation_difference(p)
            r2=(ankle-knee).rotation_difference(delta-p)
            move(A,r1);move(K,r1.inverted()@r2);move(H,r2.inverted()@Quaternion(X,tilt))
            frames.append((frame,H,goal,in_contact))
        B.context.view_layer.update()
        if i==0:reference={b.name:b.matrix.copy() for b in pose}
        if i==duration:
            seam=max(abs(x-y) for b in pose for r,s in zip(b.matrix,reference[b.name]) for x,y in zip(r,s))
    for f in act.fcurves:
        for key in f.keyframe_points:key.interpolation='LINEAR'
    zmin=100;maxslide=0
    for frame,H,goal,contact in frames:
        if scene.frame_current!=frame:scene.frame_set(frame)
        b=pose[H];worst=max(worst,(b.head-goal).length)
        for dy in [-.158,.114]:
            z=(b.matrix@V((0,dy,-.14))).z
            zmin=min(z,z)
            if contact:contacts.append(abs(z))
        w=b.head.copy()
        if name in ('Walk','Trot'):w.y-=(frame-1)*stride/duration
        if contact and H in last:maxslide=max(maxslide,(w-last[H]).length)
        if contact:last[H]=w
        else:last.pop(H,None)
    checks[name]=dict(frames=duration,seconds=duration/30,ankle_error_m=worst,sole_min_m=zmin,contact_error_m=max(contacts),sliding_m_per_frame=maxslide,seam_error=seam)
    print(name,checks[name],flush=True)
    assert max(worst,max(contacts),maxslide,seam,-zmin)<.0001
    act.use_fake_user=True
for n,d in [('Idle',90),('Walk',30),('Hello',72),('Trot',16)]:animate(n,d)
with open('motion_checks.json','w') as file:json.dump(checks,file,indent=2)
def clip(n,f):
    rig.animation_data.action=acts[n];scene.frame_set(f);B.context.view_layer.update()
if mode=='pose':
    clip('Hello',36);stage(-.81,.145)
    render('check.png',860,780,12)
    clip('Walk',8);stage(-1.57,.1,3.54);render('side.png',750,580,8)
    clip('Idle',1);stage(.23,.10,2.74);render('front.png',640,680,8)


if mode in ('full','mobile'):
    clip('Idle',1);stage(-.81,.14)
    scene.frame_start=1;scene.frame_end=90
    B.ops.object.select_all(action='DESELECT')
    obj.select_set(True);rig.select_set(True);B.context.view_layer.objects.active=rig
    if not mobile:
        B.context.preferences.filepaths.save_version=0
        scene.render.resolution_x=1400;scene.render.resolution_y=1260
        B.ops.wm.save_as_mainfile(filepath=os.path.abspath('Maiya.blend'),compress=True)
    else:
        attrib=mesh.color_attributes.new(name='CoatColors',type='BYTE_COLOR',domain='CORNER')
        for f in mesh.polygons:
            for j in f.loop_indices:
                attrib.data[j].color=mats[f.material_index].diffuse_color
        mesh.materials.clear()
        mt=mats[color('Pony palette','FFFFFF',.58)]
        mesh.materials.append(mt)
        node=mt.node_tree.nodes.new('ShaderNodeVertexColor')
        node.layer_name='CoatColors'
        mt.node_tree.links.new(node.outputs['Color'],mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    B.ops.export_scene.gltf(filepath=os.path.abspath('Maiya_mobile.glb' if mobile else 'Maiya.glb'),export_format='GLB',use_selection=True,export_animation_mode='ACTIONS',export_anim_slide_to_zero=True,export_anim_single_armature=True,export_force_sampling=True,export_frame_range=False,export_yup=True,export_optimize_animation_size=True)
    if mobile:
        clip('Trot',7);stage(-.91,.875,3.54)
        render('Maiya_mobile.png',480,420,10)
    else:
        clip('Hello',36);stage(-.81,.125,3.14)
        render('Maiya_3D.png',1500,1350,32)
if mode=='movie':
    os.makedirs('frames',exist_ok=True)
    scene.render.use_persistent_data=True
    scene.render.image_settings.file_format='JPEG'
    scene.render.image_settings.quality=93
    scene.cycles.use_denoising=True
    scene.cycles.denoiser='OPTIX'
    scene.cycles.max_bounces=2
    k=0
    for act,num in [('Hello',72),('Walk',60),('Trot',48),('Idle',90)]:
        for f in range(0,num,2):
            clip(act,1+f%checks[act]['frames'])
            a=-.81-.78*(.5-.5*cos(pi*min(1,max(0,(k-11)/34))))
            if k>=90:a=-1.59+1.85*(.5-.5*cos(pi*(k-90)/44))
            stage(a,.16+.28*sin(pi*max(0,(k-90)/44))**2,3.27+.31*min(1,max(0,(k-14)/28)))
            render('frames/%03d.jpg'%k,720,620,4)
            k+=1

