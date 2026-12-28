# Bind as a single skinned mesh.
mesh=B.data.meshes.new('Sentry')
mesh.from_pydata(verts,[],faces)
for m in mats:mesh.materials.append(m)
for f,i in zip(mesh.polygons,indices):f.material_index=i;f.use_smooth=True
bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]);bm.to_mesh(mesh);bm.free()
obj=B.data.objects.new('Sentry',mesh);scene.collection.objects.link(obj)
arm=B.data.armatures.new('Skeleton');rig=B.data.objects.new('SentryRig',arm);scene.collection.objects.link(rig)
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



