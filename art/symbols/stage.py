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
def render(name,w,h,samples):
    scene.render.resolution_x=w;scene.render.resolution_y=h
    scene.render.resolution_percentage=100
    scene.cycles.samples=samples
    scene.render.filepath=os.path.abspath(name)
    B.ops.render.render(write_still=True)

