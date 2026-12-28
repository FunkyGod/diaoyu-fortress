"""Round 3. Blender 4.2 -b --factory-startup --python forge.py -- <key>"""
from pathlib import Path
import os, sys
here=Path(__file__).resolve().parent
os.chdir(here)
key=sys.argv[-1]
read=lambda p:Path(p).read_text(encoding='utf-8-sig')
base=read('../symbols/sentry.py')
def part(a,b):
    return base[base.index(a):base.index(b,base.index(a))]
exec(base[:base.index('skin=color')])
def sub(file):exec(read('../symbols/'+file+'.py').replace('Sentry',key.title()),globals())
ride=key=='rider_light'
heavy=key=='heavy'
oil=key=='fire'
drum=key=='drummer'
rock=key=='catapult'
assert ride or heavy or oil or drum or rock
if ride:
    pony=read('../../art_samples/Maiya/make_pony.py')
    exec(pony[:pony.index('# Bind as')].replace("mode = sys.argv[-1]","mode = 'mobile'"))
    mobile=False
exec(part('skin=color','for s in sides:'))
ruby=color('Ruby','AA2036',.32)
slate=color('Moonsteel','B3C9DA',.26,.53)
night=color('Indigo','233455',.41,.25)
plum=color('Heather','693B92')
violet=color('Iris','BA78D9')
if heavy:teal,jade,deep=night,steel,night
if drum:teal,jade,deep=red,ruby,ruby
if rock:teal,jade,deep=fire,gold,shoe
if ride:teal,jade,deep=plum,violet,night
if not ride:
    exec(part('for s in sides:\n    x=.151','setbone(\'Head\',\'Body\''))
    if heavy or drum:
        setbone('Mantle','Body',(0,.198,.722))
        for s in sides:
            tube([(0,.2,.714,.19,.047),(s*.123,.311,.53,.26,.042),(s*.178,.402,.314,.29,.042),(s*.227,.411,.224,.247,.031)],ruby if drum else night)
            tube([(s*.212,.205,.72),(s*.385,.329,.53),(s*.46,.399,.313),(s*.473,.411,.227)],gold,.021)
    if oil:
        setbone('Body')
        for z,r,c in [(.712,.323,red),(.668,.363,fire),(.631,.342,red)]:hoop((0,0,z),r*X,.26*Y,.053,c)
        tube([(-.23,.13,.681,.071,.034),(-.442,.239,.56,.097,.034),(-.61,.307,.63,.068,.021),(-.71,.33,.597,.01,.01)],fire,axis=Z)
else:
    start=len(verts)
    setbone('Seat','Body',(0,.26,1.255))
    setbone('Scout','Seat',(0,0,.32))
    exec(part("setbone('Body')\nloft","for s in sides:\n    setbone('Tie").replace("setbone('Body')","setbone('Scout')"))
head=part("setbone('Head','Body'","loft([(0,0,1.283")
if ride:head=head.replace("'Head'","'RiderHead'").replace("'Body'","'Scout'").replace("'Eye'","'RiderEye'")
exec(head)
if heavy:
    exec(part("loft([(0,0,1.283","# Embossed"))
    tube([(0,-.528,1.31),(0,-.458,1.5),(0,-.27,1.63),(0,0,1.673),(0,.304,1.59),(0,.52,1.32)],slate,.042)
    for s in sides:
        tube([(s*.41,-.186,1.487,.119),(s*.545,-.177,1.529,.11),(s*.62,-.152,1.615,.082),(s*.63,-.116,1.729,.052),(s*.56,-.073,1.834,.003)],gold,axis=Y,n=16)
        ball((s*.486,-.18,1.501),(.109,.129,.135),slate)
        for j in range(3):ball((s*.56,.075,1.206-j*.097),(.083,.199,.097),steel)
        tube([(0,-.477,.943,.027),(s*.065,-.476,.94,.042),(s*.155,-.44,.892,.032),(s*.232,-.409,.918,.004)],lash,axis=Z)
        tube([(s*.036,-.392,.817,.046),(s*.054,-.383,.754,.042),(s*.024,-.364,.697,.003)],ink)
    block((0,-.558,1.335),(.152,.05,.152),gold,.014,(0,.785,0))
    block((0,-.586,1.335),(.092,.027,.092),ruby,.014,(0,.785,0))
    bowStart=len(verts)
    exec(part('pivot=V','arms=[]'))
    for j in range(bowStart,len(verts)):
        v=V(verts[j]);v.x*=1.39;v.y=-.325+1.19*(v.y+.325);v.z=.59+1.15*(v.z-.59);verts[j]=v
    for n in ['String-1','String1','Bolt']:
        b,v=bones[n];v=V(v);bones[n]=(b,(v.x*1.39,-.325+1.19*(v.y+.325),.59+1.15*(v.z-.59)))
    setbone('Bow')
    for s in sides:
        block((s*.123,-.79,.586),(.097,.128,.143),slate,.021,(0,.23*s,.16*s))
        tube([(s*.163,-.817,.56,.054),(s*.298,-.852,.537,.042),(s*.42,-.949,.628,.003)],gold,axis=Z)
elif ride:
    loft([(0,0,1.29,.55,.5),(0,0,1.49,.54,.5),(0,.041,1.677,.326,.31),(0,.093,1.736,.074,.074)],plum,32)
    hoop((0,0,1.323),.538*X,.504*Y,.103,ivory,40)
    for i in range(24):
        a=TAU*i/24
        ball((.542*cos(a),.509*sin(a),1.328+.018*sin(5*a)),(.108,.108,.122),ivory,12,7)
    ball((0,.084,1.742),(.086,.086,.086),red)
    block((0,-.602,1.347),(.172,.04,.172),gold,.014,(0,.785,0))
    ball((0,-.631,1.347),(.072,.031,.072),plum)
else:
    band=gold if rock else red
    for z,r,c in [(1.325,.075,band),(1.275,.021,lemon if rock else ruby)]:
        hoop((0,.017,z),X*.516,Y*.485,r,c,44)
    if oil:
        for s in sides:
            ball((s*.427,.047,1.479),(.228,.222,.222),ink)
            ball((s*.427,-.117,1.56),(.099,.064,.06),shoe)
            for j in [-1,1]:
                ball((s*.476+j*.075,-.212,1.429+j*.035),(.113,.06,.092),red)
                tube([(s*.51,-.187,1.407,.057,.028),(s*.624,-.127,1.255,.048,.025),(s*(.655+.04*j),-.104,1.085+j*.07,.022,.015)],red)
            ball((s*.477,-.266,1.429),(.052,.034,.052),gold)
    else:
        ball((0,.161,1.61),(.184,.198,.173),ink)
        hoop((0,.15,1.575),.174*X,.176*Y,.038,band)
        ball((-.47,-.293,1.327),(.103,.089,.109),band)
        for s in sides:
            tube([(-.467,-.241,1.33,.077),(-.598,-.172,1.358+s*.091,.067),(-.711,.013,1.287+s*.139,.009)],band,axis=Z)
        if drum:ball((0,-.527,1.332),(.061,.033,.061),lemon)

if ride:
    def mounted(p):return V((0,.366,1.045))+V(p)*.86
    for i in range(start,len(verts)):verts[i]=mounted(verts[i])
    for n in list(bones)[list(bones).index('Scout'):]:
        parent,v=bones[n];bones[n]=parent,mounted(v)
    setbone('Seat')
    for s in sides:
        tube([(s*.135,.31,1.342,.125),(s*.324,.247,1.277,.137),(s*.452,.105,1.124,.119),(s*.465,.108,1.025,.104)],plum)
        ball((s*.485,.106,.971),(.107,.108,.158),shoe)
        ball((s*.485,.041,.863),(.115,.184,.09),shoe)
        hoop((s*.485,.11,1.015),X*.106,Y*.103,.018,gold,22)
        block((s*.485,.012,.78),(.25,.109,.034),gold)
        tube([(s*.59,.012,.8),(s*.597,.04,.934),(s*.43,.123,1.109)],gold,.015,Y)
    setbone('Scout')
    tube([(.219,.344,1.619,.114),(.385,.174,1.457,.115),(.332,-.049,1.49,.077)],plum)
    ball((.332,-.049,1.49),(.086,.081,.083),skin)
    tube([(.335,-.05,1.485),(.438,-.281,1.368),(.497,-.567,1.293)],shoe,.018)
    shoulder=V((-.236,.344,1.601));elbow=V((-.539,.486,1.381));hand=V((-.712,.155,1.493))
    setbone('LanceArm','Scout',shoulder)
    ball(shoulder,(.14,.118,.099),violet)
    tube([(*shoulder,.125),(*elbow,.119)],plum,axis=Z)
    setbone('LanceCuff','LanceArm',elbow)
    ball(elbow,(.121,.129,.114),plum)
    tube([(*elbow,.113),(*elbow.lerp(hand,.8),.088)],plum)
    for j in [.52,.77]:tube([elbow.lerp(hand,j),elbow.lerp(hand,j+.076)],lemon,.101)
    setbone('Lance','LanceCuff',hand)
    ball(hand,(.097,.109,.099),skin)
    ball(hand-.053*X+.048*Z,(.065,.06,.048),skin)
    def point(t):return hand-Y*t
    tube([point(-.65),point(1.32)],bow,.032)
    for j in [-.68,-.24,.25,1.12,1.22]:
        tube([point(j),point(j+.061)],gold,.047)
    tube([(*point(1.266),.041),(*point(1.372),.084),(*point(1.62),.002)],slate,n=6,steps=1)
    for s in sides:
        tube([(*point(1.186),.072),(*point(1.1),.069),(* (point(.931)+.084*Z*s),.042),(*(point(.859)+.093*Z*s),.003)],red)
elif oil:
    pot=V((0,-.531,.513))
    setbone('Pot','Body',pot)
    clay=color('Ochre clay','B6542E',.44)
    loft([(0,pot.y,z,r,r) for z,r in [(.291,.153),(.356,.215),(.475,.259),(.587,.245),(.671,.173),(.70,.117),(.748,.112)]],clay,28)
    for z,r,c in [(.313,.179,shoe),(.56,.259,gold),(.74,.128,shoe),(.709,.12,gold)]:
        hoop((0,pot.y,z),X*r,Y*r,.019,c)
    for j in range(12):
        a=j*TAU/12
        block((.26*sin(a),pot.y-.26*cos(a),.476),(.088,.019,.087),gold,.006,(0,.785,a))
    tube([(0,pot.y,.74),(.036,-.594,.784),(.14,-.635,.812)],lash,.022)
    setbone('Blaze','Pot',(.14,-.635,.812))
    for x,h,c,y in [(0,.292,red,0),(-.052,.208,fire,-.024),(.018,.183,lemon,-.041),(.005,.112,bright,-.062)]:
        tube([(.14+x,-.635+y,.797,.044),(.15+x,-.664+y,.799+h*.36,.077),(.209+x,-.661+y,.799+h*.714,.04),(.191+x,-.672+y,.799+h,.001)],c)
elif drum:
    setbone('Body')
    loft([(0,-.538,z,r,r) for z,r in [(.176,.35),(.315,.389),(.431,.393),(.554,.35)]],ruby,36)
    loft([(0,-.538,z,.35,.35) for z in [.547,.573]],ivory,36)
    for z,r in [(.191,.348),(.553,.354),(.225,.363),(.508,.37)]:
        hoop((0,-.538,z),r*X,r*Y,.016,gold)
    for i in range(18):
        a=i*TAU/18;d=V((sin(a),-cos(a),0));v=V((0,-.538,.359))
        ball(v+.382*d+.123*Z,(.024,)*3,lemon,10,6)
        block(v+.395*d,(.104,.021,.104),gold,.009,(0,.785,a))
        block(v+.407*d,(.052,.022,.052),red,.007,(0,.785,a))
elif rock:
    setbone('Root')
    for s in sides:
        block((s*.288,-.737,.226),(.1,.679,.115),bow)
        for t in [-1,1]:
            tube([(s*.288,-.737+t*.28,.24),(s*.288,-.785,.649)],salt,.054)
            ctr=V((s*.367,-.737+t*.244,.176))
            tube([ctr-.057*X,ctr+.057*X],shoe,.176,Z,24,1)
            hoop(ctr+.061*s*X,.128*Y,.128*Z,.014,gold,24)
            tube([ctr,ctr+.091*s*X],gold,.057,Z)
    for y,z in [(-.493,.176),(-.981,.176),(-.785,.649)]:
        tube([(-.416,y,z),(.416,y,z)],steel,.049,Z)
    axis=V((0,-.785,.649))
    setbone('Lever','Root',axis)
    block(axis,(.119,.95,.087),bow)
    block(axis-.398*Y,(.243,.176,.176),steel)
    for j in [-.45,-.34,.23,.298]:block(axis+j*Y,(.134,.028,.104),gold)
    cup=axis+.364*Y+.042*Z
    loft([(0,cup.y,cup.z,.099,.099),(0,cup.y,cup.z+.087,.191,.191)],shoe)
    hoop(cup+.087*Z,.192*X,.192*Y,.016,gold)
    stone=cup+.155*Z
    setbone('Stone','Body',stone)
    ball(stone,(.162,.169,.158),steel,10,6)
if not ride:
    code=part("arms=[]","sub('bind')")
    if not heavy:
        held="(.247,-.492,.496)" if oil else "(.459,-.373,.72)" if drum else "(.193,-.418,.793)"
        code=code.replace("(.392", "(.392").replace("s*.125,(-.53 if s>0 else -.362),.53","s*"+held[1:-1]).replace("s*.392,-.251,.493","s*.475,-.202,.459")
    exec(code)
    if drum:
        for A,K,H,s,p,q,h in arms:
            setbone(H)
            tip=V((s*.212,-.64,.663))
            tube([h+(h-tip)*.42,tip],bow,.033)
            ball(tip,(.09,)*3,red)
            hoop(tip,X*.088,Y*.088,.009,gold,18)
sub('bind')
sub('stage')
scene.view_settings.exposure=-.58
def reach(p,q,h,target):
    delta=target-p;u=delta.normalized()
    d=(q-p).length;e=(h-q).length
    assert abs(d-e)<delta.length<d+e,(key,p,h,target,d+e,delta.length)
    l=(delta.length_squared+d*d-e*e)/(2*delta.length)
    pole=q-p
    joint=u*l+(pole-u*pole.dot(u)).normalized()*sqrt(max(0,d*d-l*l))
    return (q-p).rotation_difference(joint),(h-q).rotation_difference(delta-joint)
if ride:
    rider_anim="""
        jab=smooth((t-.22)/.226)*smooth((.89-t)/.33) if name=='Attack' else 0
        wind=smooth(t/.206)*smooth((.4-t)/.194) if name=='Attack' else 0
        bob=.014*(1-cos(2*a)) if trot else 0
        move('Scout',(.076*jab-.039*wind+.031*sin(2*a) if trot else .084*jab-.039*wind,0,-.041*jab),d=(0,0,bob))
        move('RiderHead',(.012*sin(2*a)-.046*jab,.028*sin(a),.042*jab))
        for side in [-1,1]:move('RiderEye'+str(side),scale=(1,1,1-.94*max(0,1-abs(t-.77)*25)))
        grip=hand+V((0,.151*wind-.331*jab,.117*wind+.072*jab+.023*sin(a)))
        rot=Quaternion(X,-.405+.412*jab-.083*wind+.034*sin(a))
        q1,q2=reach(shoulder,elbow,hand,grip)
        move('LanceArm',q1);move('LanceCuff',q1.inverted()@q2);move('Lance',q2.inverted()@rot)
"""
    code=pony[pony.index('import json\nfrom mathutils import Euler'):pony.index('for n,d in')].replace('frame=i+1','frame=i').replace("move('Body',d=offset)","move('Body',d=offset)"+rider_anim)
    exec(code)
    for n,d in [('Idle',90),('Trot',16),('Attack',27)]:animate(n,d)
    Path('hooves.json').write_text(json.dumps(checks,indent=2))
    period=27;preview=0;az=-1.045;el=.21;span=3.51;aimAt=(0,-.073,1.33)
else:
    attack,period,preview,az,el,span,aimAt={
      'heavy':('Shoot',24,9,-.54,.232,2.42,(0,-.13,.87)),
      'fire':('Throw',36,0,.49,.14,2.16,(0,-.089,.86)),
      'drummer':('Beat',24,3,-.38,.302,2.32,(0,-.15,.84)),
      'catapult':('Shoot',42,0,-.72,.28,2.55,(0,-.38,.83))
    }[key]
    exec(part('pose=rig.pose','for name,frames'))
    for name,frames in [('Idle',90),(attack,period)]:
        act=B.data.actions.new(name);acts[name]=act;act.use_fake_user=True;rig.animation_data.action=act
        def move(n,r=(0,0,0),d=(0,0,0),scale=(1,1,1)):
            pb=pose[n];pb.location=d;pb.scale=scale
            Q=Euler(r).to_quaternion() if type(r)==tuple else r
            if pb.rotation_quaternion.dot(Q)<0:Q.negate()
            pb.rotation_quaternion=Q
            for prop in ('rotation_quaternion','location','scale'):pb.keyframe_insert(data_path=prop,frame=i,group=n)
        for i in range(frames+1):
            a=i*TAU/frames
            def E(l,r):
                f=min(1,max(0,(i-l)/(r-l))) if name==attack else 0
                return f*f*(3-2*f)
            recoil=E(10,12)*(1-E(12,18)) if heavy else 0
            lift=E(0,9)*(1-E(14,24)) if heavy else E(0,11)*(1-E(14,26)) if oil else E(0,6)*(1-E(6,11)) if rock else 0
            sway=.037*sin(a) if name=='Idle' else 0
            move('Body',(.046*recoil,0,sway),(0,.015*recoil,.007*sin(a) if name=='Idle' else 0))
            move('Head',(.048*lift-.024*recoil+.018*sin(a),.024*cos(a)-.024,.021*sin(a)))
            if heavy or drum:move('Mantle',(.078*sin(a)-recoil*.18,0,.04*sin(a)))
            if heavy:
                fly=E(10,13);vanish=E(12,13)*(1-E(20,23))
                rot=Quaternion(X,-.068*lift-.085*recoil)
                dp=V((0,-.02*lift+.069*recoil,.057*lift+.016*recoil))
                move('Bow',rot,dp)
                move('Bolt',d=(0,-.37*(fly-E(13,19)),0),scale=(1-vanish*.999,)*3)
            elif oil:
                f=E(12,23);reset=E(24,29)
                dp=V((0,-.09*lift-.91*(f-reset),.195*lift+.31*(f-reset)+1.54*f*(1-f)))
                move('Pot',(1.4*(f-reset),0,0),dp,(1-.999*E(20,23)*(1-E(29,35)),)*3)
                move('Blaze',(.13*sin(3*a),.16*sin(2*a),0),scale=(1,1,1+.13*cos(4*a)))
            elif rock:
                turn=E(12,19)*(1-E(24,35));f=E(19,27);re=E(28,36)
                qr=Quaternion(X,turn*1.436)
                move('Lever',qr)
                delta=axis+qr@(stone-axis)-stone
                move('Stone',d=delta+Z*(.094*lift+.19*(f-re)+.66*f*(1-f))-Y*(1.11*(f-re)),scale=(1-.999*E(24,27)*(1-E(35,41)),)*3)
            for A,K,H,s,p,q,h in arms:
                blink=max(0,1-abs(i-67)/3)**1.4 if name=='Idle' else 0
                move('Eye'+str(s),scale=(1,1,1-.954*blink))
                move('Tie'+str(s),(.125*sin(2*a)+recoil*.2,.12*sin(a+s)-.072*recoil,0))
                if heavy:
                    move('String'+str(s),scale=(1,1-.91*(fly-E(15,23)),1))
                    target=pivot+dp+rot@(h-pivot)
                elif drum:
                    up=.5+.5*s*sin(a) if name==attack else .48+.04*s*sin(a)
                    rot=Quaternion(X,-.935*up)
                    target=h+Z*(.165*up)+X*(s*.029*up)
                else:
                    rot=Quaternion(X,0)
                    if oil:target=h+V((.092*s*E(12,17)*(1-E(27,35)),-.09*lift-.055*E(12,15)*(1-E(15,23)),.195*lift))
                    else:target=h+.094*lift*Z+V((.208*s,.186,-.17))*E(9,13)*(1-E(35,42))
                q1,q2=reach(p,q,h,target)
                move(A,q1);move(K,q1.inverted()@q2);move(H,q2.inverted()@rot)
        for curve in act.fcurves:
            for kp in curve.keyframe_points:kp.interpolation='LINEAR'
scene.frame_start=0;scene.frame_end=period;scene.frame_set(preview)
B.ops.object.select_all(action='DESELECT')
obj.select_set(True);rig.select_set(True);B.context.view_layer.objects.active=rig
stage(az,el,span);aim(cam,aimAt)
B.context.preferences.filepaths.save_version=0
B.ops.wm.save_as_mainfile(filepath=os.path.abspath(key+'.blend'),compress=True)
B.ops.export_scene.gltf(filepath=str(assets/(key+'.glb')),export_format='GLB',use_selection=True,export_animation_mode='ACTIONS',export_anim_slide_to_zero=True,export_anim_single_armature=True,export_force_sampling=True,export_frame_range=False,export_yup=True,export_optimize_animation_size=True)
render(str(assets/(key+'.png')),768,768,20)
scene.frame_set(dict(heavy=12,fire=17,catapult=20,drummer=6,rider_light=13)[key])
stage(-1.31,.21,span*1.21);aim(cam,V(aimAt)-.22*Y)
render(key+'_action.png',384,384,7)


