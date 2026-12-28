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



from mathutils import Euler
from pathlib import Path
assets=Path('../../public/assets/models').resolve()
def sub(file):exec(Path(file+'.py').read_text(encoding='utf-8-sig'),globals())
def block(center,size,c,rounding=.012,rot=(0,0,0)):
    v=V(size)*.5;M=Euler(rot).to_matrix(); bm=bmesh.new()
    bmesh.ops.create_cube(bm,size=2)
    for a in bm.verts:a.co=V(tuple(x*y for x,y in zip(a.co,v)))
    bmesh.ops.bevel(bm,geom=list(bm.edges),offset=min(rounding,min(v)*.88),segments=3,affect='EDGES',profile=.5)
    bm.verts.index_update()
    ids=[put(V(center)+M@a.co) for a in bm.verts]
    for f in bm.faces:face(tuple(ids[a.index] for a in f.verts),c)
    bm.free()
skin=color('Peach','FFBE84',.6);bow=color('Walnut','904825');shoe=color('Boots','49271D')
lash=color('Liner','29171A');iris=color('Warm brown','8D3E1D',.24);bright=color('Spark','FFFBE8');ivory=color('Silk','FFEFD4',.35)
pink=color('Cheek','FC8870');teal=color('Silk robe','15897B');jade=color('Jade lamellar','37B8A0',.37)
deep=color('Dark teal','0D444A');red=color('Vermilion','DB3B22');fire=color('Silk thread','FD7033')
gold=color('Bronze','EDA23B',.34,.48);lemon=color('Gold trim','FFDB6C',.27,.36)
steel=color('Steel','66798C',.33,.54);ink=color('Hair','442123');salt=color('Boot shine','AB6239')
sides=[-1,1]
for s in sides:
    x=.151*s
    setbone('Thigh'+str(s),'Root',(x,0,.416));ball((x,0,.301),(.148,.144,.177),deep)
    setbone('Boot'+str(s),'Thigh'+str(s),(x,0,.237))
    loft([(x,-.055,0,.142,.181),(x,-.055,.03,.153,.187),(x,-.065,.082,.15,.179),(x,-.03,.138,.133,.148),(x,0,.222,.128,.127)],shoe,20,1)
    hoop((x,0,.211),X*.133,Y*.137,.023,salt,22)
    hoop((x,-.055,.034),X*.15,Y*.185,.013,ink,22)
    block((x,-.148,.161),(.085,.032,.055),gold)
    ball((x,-.169,.16),(.018,.01,.018),lemon,10,6)
setbone('Body')
loft([(0,0,.243,.287,.212),(0,0,.296,.321,.235),(0,0,.5,.281,.2),(0,0,.663,.324,.235),(0,0,.764,.237,.187)],teal,28)
for j in range(14):
    a=TAU*j/14
    block((.31*sin(a),-.225*cos(a),.327),(.122,.044,.159),gold if j%2==0 else jade,.013,(.10,0,a))
    ball((.336*sin(a),-.25*cos(a),.373),(.013,.013,.013),lemon,10,6)
loft([(0,0,.396,.326,.246),(0,0,.453,.321,.244),(0,0,.486,.312,.239)],shoe,28,1)
block((0,-.257,.448),(.134,.039,.093),gold)
block((0,-.277,.448),(.072,.022,.061),teal)
for k in range(2):hoop((0,0,.727+.032*k),X*(.313-.032*k),Y*.232,.04,lemon if k else gold,32)
for s in sides:
    setbone('Tie'+str(s),'Body',(s*.16,.175,.69))
    tube([(s*.14,.147,.71,.056,.024),(s*.245,.255,.62,.062,.019),(s*.384,.283,.51,.067,.018),(s*.448,.211,.528,.008,.006)],gold if s>0 else red,axis=X)
setbone('Head','Body',(0,0,.78))
C=V((0,-.014,1.095))
ball((0,.062,1.159),(.528,.486,.477),ink,36,20)
ball(C,(.509,.462,.44),skin,48,28,warp=lambda x,y,z:(x*(1-.14*z),y,z))
def front(x,z):
    h=(z-C.z)/.44
    return C.y-.462*sqrt(max(.001,1-h*h-(x/.509/(1-.14*h))**2))
for s in sides:
    ball((s*.49,-.018,1.018),(.089,.068,.109),skin)
    ball((s*.524,-.077,1.015),(.039,.012,.061),pink,12,8)
    ball((s*.47,-.14,1.206),(.068,.107,.15),ink)
    ball((s*.414,-.198,1.209),(.084,.106,.098),ink)
    xpos=s*.208;P=V((xpos,front(xpos,1.046),1.046))
    u=V((.91,.414*s,0));v=V((.414*s,-.91,0))
    def eye(a,b,z,x,y,h,m,n=24):
        ball(P+s*a*u+b*v+z*Z,(x,y,h),m,n,max(6,n//2),(u,v,Z))
    eye(.096,-.034,-.114,.107,.036,.048,pink)
    eye(.09,.002,-.113,.012,.004,.005,ivory,10)
    eye(.122,.001,-.111,.01,.004,.005,ivory,10)
    setbone('Eye'+str(s),'Head',P)
    eye(0,-.019,.003,.118,.052,.139,lash,32)
    eye(0,-.011,-.008,.108,.049,.13,ivory,32)
    eye(-.009,.012,-.004,.089,.046,.117,iris,28)
    eye(-.009,.03,.016,.074,.039,.093,lash)
    eye(-.027*s,.067,.058,.022,.008,.024,bright,16)
    eye(.029*s,.064,-.039,.011,.005,.01,bright,12)
    setbone('Head')
    tube([(s*x,front(x,z)-.008,z,r) for x,z,r in [(.109,1.19,.005),(.175,1.218,.021),(.251,1.241,.022),(.309,1.227,.002)]],ink,axis=Z,n=9)
tube([(x,front(x,z)-.003,z,r) for x,z,r in [(-.067,.919,.003),(0,.893,.009),(.07,.919,.003)]],shoe,axis=Z,n=8)
for i in [-2,-1,0,1,2]:
    x=i*.152
    tube([(x-.021,front(x,1.385),1.385,.125,.073),(x,front(x,1.306)-.001,1.319,.095,.055),(x+.072,front(x+.072,1.246),1.246+.02*cos(i),.002,.003)],ink)
loft([(0,0,1.283,.543,.51),(0,0,1.355,.548,.511),(0,0,1.511,.472,.414),(0,0,1.638,.221,.201),(0,0,1.657,.089,.075)],teal,36)
for s in sides:
    tube([(s*.462,.01,1.335,.092,.082),(s*.55,.11,1.198,.071,.075),(s*.572,.12,1.083,.082,.042),(s*.63,.138,1.026,.027,.021)],deep,axis=Y,n=12)
    tube([(s*.404,-.333,1.313),(s*.358,-.29,1.484),(s*.202,-.164,1.61),(.0,.0,1.66)],jade,.016,axis=Y)
for z,r,c in [(1.286,.043,gold),(1.343,.012,lemon)]:
    hoop((0,0,z),X*.55,Y*.522,r,c,48)
for j in range(-4,5):
    a=j*.315
    ball((.553*sin(a),-.566*cos(a),1.286),(.016,.016,.016),lemon,10,6)
# Embossed fish, matching the illustrated headband.
block((-.018,-.56,1.338),(.119,.045,.119),gold,.012,(0,.785,0))
for s in sides:block((.072,-.564,1.338+s*.018),(.069,.024,.036),lemon,.009,(0,-s*.61,0))
ball((-.046,-.587,1.346),(.013,.007,.014),lash,12,8)
setbone('Plume','Head',(0,0,1.637))
loft([(0,0,1.605,.088,.088),(0,0,1.68,.088,.087),(0,0,1.711,.058,.058)],gold,16)
for i in [-1,0,1]:
    h=1.874-i*i*.033
    tube([(0,.0,1.682,.044,.034),(.02*i,.039,1.789,.069,.065),(.052*i,.196,h,.085,.092),(.091*i,.365,h-.047,.074,.069),(.134*i,.48,h-.196,.008,.009)],fire if i==-1 else red,axis=X,n=12)
# Both hands and stock move as a unit; shoulder-elbow chain solved per frame.
pivot=V((0,-.325,.59))
setbone('Bow','Body',pivot)
for s in sides:
    block((s*.04,-.679,.623),(.034,.171,.034),lemon)
block((.011,-.489,.583),(.139,.673,.12),bow,.019)
block((.013,-.536,.639),(.108,.552,.029),gold,.008)
block((.011,-.426,.619),(.114,.269,.145),deep,.014)
for i in range(4):
    block((.011,-.345-i*.058,.693),(.089,.045,.012),salt,.006)
for y in [-.72,-.59,-.27]:
    block((.011,y,.584),(.154,.045,.13),gold)
for s in sides:
    tube([(0,-.731,.605,.038,.044),(s*.163,-.726,.609,.052,.057),(s*.35,-.607,.608,.043,.049),(s*.479,-.567,.609,.032,.024),(s*.531,-.61,.608,.013,.013)],teal,axis=Z,n=12)
    tube([(0,-.785,.612),(s*.192,-.777,.612),(s*.376,-.642,.611),(s*.514,-.641,.609)],lemon,.012,Z)
    ball((s*.499,-.586,.609),(.038,.037,.043),gold,14,8)
block((.011,-.80,.596),(.153,.089,.125),steel)
block((.012,-.847,.595),(.076,.012,.071),gold,.008,(0,.785,0))
setbone('Bolt','Bow',(.011,-.8,.68))
tube([(.011,-.514,.673),(.011,-.919,.673)],bow,.015,Z,8,1)
tube([(.011,-.862,.673,.044,.028),(.011,-.902,.673,.037,.024),(.011,-.977,.673,.001,.001)],steel,axis=X,n=8,steps=1)
for s in sides:
    root=V((s*.499,-.586,.609));end=V((0,-.341,.611))
    setbone('String'+str(s),'Bow',root)
    tube([root,end],ivory,.006,Z,6,1)
arms=[]
for s in sides:
    A,K,H='Upper'+str(s),'Elbow'+str(s),'Hand'+str(s)
    p=V((s*.284,0,.688));q=V((s*.392,-.251,.493));h=V((s*.125,(-.53 if s>0 else -.362),.53))
    arms.append((A,K,H,s,p,q,h))
    setbone(A,'Body',p);setbone(K,A,q);setbone(H,K,h)
    def sleeve(pt):
        k=min(1,max(0,((pt-q).dot((q-p).normalized())+.069)/.137))
        return {A:1-k,K:k}
    setbone(sleeve)
    tube([(*p,.134),(*p.lerp(q,.51),.142),(*q,.134),(*q.lerp(h,.52),.103)],teal,axis=X,n=16)
    setbone(A)
    ball(p,(.168,.175,.106),jade)
    hoop((p.x,p.y,p.z-.031),X*.161,Y*.172,.017,gold,22)
    ball((p.x+s*.15,p.y-.023,p.z),(.034,.036,.032),lemon,12,8)
    setbone(K)
    tube([(*q.lerp(h,t),r) for t,r in [(.37,.112),(.67,.115),(.91,.085)]],shoe,axis=Z,n=14)
    for j in [.39,.72]:tube([(*q.lerp(h,t),.118) for t in [j,j+.083]],gold,axis=Z,n=14,steps=1)
    setbone(H)
    ball(h,(.093,.096,.093),skin)
    ball(h+V((s*.013,-.069,.045)),(.053,.045,.048),skin,14,8)
    for j in [-1,0,1]:ball(h+V((-.042*s,-.058,j*.035-.021)),(.041,.038,.026),skin,12,6)
sub('bind')
sub('stage')
scene.view_settings.exposure=-.58

pose=rig.pose.bones
rig.animation_data_create()
acts={}
for name,frames in [('Idle',90),('Shoot',24)]:
    act=B.data.actions.new(name);acts[name]=act;act.use_fake_user=True;rig.animation_data.action=act
    def move(n,r=(0,0,0),d=(0,0,0),scale=(1,1,1)):
        pb=pose[n];pb.location=d;pb.scale=scale
        Q=Euler(r).to_quaternion() if type(r)==tuple else r
        if pb.rotation_quaternion.dot(Q)<0:Q.negate()
        pb.rotation_quaternion=Q
        for prop in ('rotation_quaternion','location','scale'):pb.keyframe_insert(data_path=prop,frame=frame,group=n)
    for i in range(frames+1):
        t=i/frames;a=TAU*t;frame=i
        def ease(l,r):
            f=min(1,max(0,(i-l)/(r-l)))
            return f*f*(3-2*f)
        shot=name=='Shoot'
        lift=ease(0,9)*(1-ease(14,24)) if shot else 0
        recoil=ease(10,12)*(1-ease(12,18)) if shot else 0
        fly=ease(10,13) if shot else 0
        disappear=ease(12,13)*(1-ease(20,23)) if shot else 0
        bowRot=Quaternion(X,-.08*lift-.111*recoil)
        dp=V((0,-.015*lift+.069*recoil,.071*lift+.022*recoil))
        move('Body',(.046*recoil,0,.037*sin(a)*(1-lift)),(0,.015*recoil,.007*sin(a)))
        move('Head',(.048*lift-.024*recoil+.018*sin(a),.024*cos(a)-.024,.021*sin(a)))
        move('Plume',(.111*sin(a)-.17*recoil,.065*sin(a*2),0))
        move('Bow',bowRot,dp)
        move('Bolt',d=(0,-.342*(fly-ease(13,19) if shot else 0),0),scale=(1-disappear*.999,)*3)
        for A,K,H,s,p,q,h in arms:
            blink=max(0,1-abs(i-67)/3)**1.4 if not shot else 0
            move('Eye'+str(s),scale=(1,1,1-.954*blink))
            move('Tie'+str(s),(.125*sin(2*a)+recoil*.2,.12*sin(a+s)-.072*recoil,0))
            base=V((s*.499,-.586,.609))
            dist=V((0,-.341,.611))-base
            new=dist+V((0,-.21*(fly-ease(15,23) if shot else 0),0))
            # Only the local draw depth changes, keeping both bowstring tips attached.
            move('String'+str(s),scale=(1,new.y/dist.y,1))
            target=pivot+dp+bowRot@(h-pivot)
            delta=target-p;u=delta.normalized()
            d=(q-p).length;e=(h-q).length
            assert abs(d-e)<delta.length<d+e
            l=(delta.length_squared+d*d-e*e)/(2*delta.length)
            pole=q-p
            joint=u*l+(pole-u*pole.dot(u)).normalized()*sqrt(max(0,d*d-l*l))
            Q1=(q-p).rotation_difference(joint)
            Q2=(h-q).rotation_difference(delta-joint)
            move(A,Q1);move(K,Q1.inverted()@Q2);move(H,Q2.inverted()@bowRot)
    for curve in act.fcurves:
        for k in curve.keyframe_points:k.interpolation='LINEAR'
scene.frame_start=0;scene.frame_end=24;scene.frame_set(9)
B.ops.object.select_all(action='DESELECT')
obj.select_set(True);rig.select_set(True);B.context.view_layer.objects.active=rig
stage(-.53,.23,2.32)
aim(cam,(0,-.04,.96))
if mode=='final':
    B.context.preferences.filepaths.save_version=0
    B.ops.wm.save_as_mainfile(filepath=os.path.abspath('crossbowman.blend'),compress=True)
    B.ops.export_scene.gltf(filepath=str(assets/'crossbowman.glb'),export_format='GLB',use_selection=True,export_animation_mode='ACTIONS',export_anim_slide_to_zero=True,export_anim_single_armature=True,export_force_sampling=True,export_frame_range=False,export_yup=True,export_optimize_animation_size=True)
    render(str(assets/'crossbowman.png'),768,768,18)
else:
    render('sentry_try.png',480,480,7)
    stage(.24,.07,2.28);aim(cam,(0,-.04,.96));scene.frame_set(0)
    render('sentry_front.png',480,480,7)

