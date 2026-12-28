from pathlib import Path
exec(Path(__file__).with_name('sentry.py').read_text(encoding='utf-8-sig').split('skin=color')[0])
assets=Path('../../public/assets/models').resolve()
exec(Path('stage.py').read_text(encoding='utf-8-sig'))
scene.view_settings.exposure=-.40
for id,z,angle,size in [('gate',1.78,-.289,4.34),('whip_flag',1.47,.234,3.5)]:
    before=set(scene.objects)
    B.ops.import_scene.gltf(filepath=str(assets/(id+'.glb')))
    scene.frame_set(0)
    stage(angle,.125,size)
    cam.location.z=z+.92
    aim(cam,(0,0,z))
    render(str(assets/(id+'.png')),768,768,16)
    for o in set(scene.objects)-before:B.data.objects.remove(o,do_unlink=True)

