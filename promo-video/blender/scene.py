import bpy, math, os
from mathutils import Vector
from math import sin, cos, pi

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'public', 'blender', 'gallery-3d.mp4')
FRAME_DIR = os.path.join(ROOT, 'blender-frames')
os.makedirs(FRAME_DIR, exist_ok=True)
IMG_DIR = os.path.join(ROOT, 'public', 'online')

# Clean scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
    pass

scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = 450
scene.render.resolution_y = 800
scene.render.resolution_percentage = 100
scene.render.fps = 30
scene.frame_start = 1
scene.frame_end = 180
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = os.path.join(FRAME_DIR, 'frame_')
scene.render.film_transparent = False
scene.world.color = (0.002, 0.003, 0.008)

# Color management
scene.view_settings.look = 'AgX - Medium High Contrast'

# helpers
def mat_principled(name, base, metallic=0.0, rough=0.4, emission=None, emission_strength=0.0):
    m=bpy.data.materials.new(name); m.use_nodes=True
    bsdf=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value=(*base,1)
    bsdf.inputs['Metallic'].default_value=metallic
    bsdf.inputs['Roughness'].default_value=rough
    if emission:
        bsdf.inputs['Emission Color'].default_value=(*emission,1)
        bsdf.inputs['Emission Strength'].default_value=emission_strength
    return m

def add_cube(name, loc, scale, mat, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o=bpy.context.object; o.name=name; o.scale=scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(mat)
    if bevel:
        mod=o.modifiers.new('Soft edges','BEVEL'); mod.width=bevel; mod.segments=4
    return o

def point_camera(cam, target):
    direction=Vector(target)-cam.location
    cam.rotation_euler=direction.to_track_quat('-Z','Y').to_euler()

def add_text(body, loc, size, mat, extrude=0.02):
    bpy.ops.object.text_add(location=loc, rotation=(math.radians(90),0,0))
    t=bpy.context.object; t.data.body=body; t.data.align_x='CENTER'; t.data.align_y='CENTER'; t.data.size=size; t.data.extrude=extrude; t.data.bevel_depth=0.008; t.data.materials.append(mat)
    return t

def add_card(name, path, loc, size=(2.6,3.9), rot_z=0.0):
    bpy.ops.mesh.primitive_plane_add(size=2, location=loc, rotation=(math.radians(90),0,rot_z))
    o=bpy.context.object; o.name=name; o.scale=(size[0]/2,size[1]/2,1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    solid=o.modifiers.new('Card depth','SOLIDIFY'); solid.thickness=0.055
    bevel=o.modifiers.new('Card bevel','BEVEL'); bevel.width=0.06; bevel.segments=4
    mat=bpy.data.materials.new(name+' image'); mat.use_nodes=True
    nt=mat.node_tree; nt.nodes.clear()
    out=nt.nodes.new('ShaderNodeOutputMaterial'); bsdf=nt.nodes.new('ShaderNodeBsdfPrincipled'); tex=nt.nodes.new('ShaderNodeTexImage')
    try: tex.image=bpy.data.images.load(path, check_existing=True)
    except: pass
    bsdf.inputs['Roughness'].default_value=0.28; bsdf.inputs['Specular IOR Level'].default_value=0.45
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color']); nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha']); nt.links.new(bsdf.outputs['BSDF'],out.inputs['Surface'])
    o.data.materials.append(mat)
    return o

neon=mat_principled('Neon lime',(0.25,0.8,0.04),metallic=0.25,rough=0.25,emission=(0.32,1.0,0.07),emission_strength=7)
white=mat_principled('White',(0.8,0.85,1.0),metallic=0.15,rough=0.22,emission=(0.7,0.8,1.0),emission_strength=1.8)
dark=mat_principled('Backdrop',(0.004,0.007,0.018),metallic=0.0,rough=0.8)

# camera
bpy.ops.object.camera_add(location=(0,-14,1.0))
cam=bpy.context.object; cam.data.lens=52; cam.data.sensor_width=36
point_camera(cam,(0,0,1.2)); scene.camera=cam

# backdrop and floor glow
add_cube('Backdrop',(0,4,1.4),(8,0.08,9),dark,bevel=0.1)
# grid lines behind subject
for x in [-5,-3,-1,1,3,5]: add_cube('GridV',(x,3.75,1.4),(0.008,0.03,5.5),neon)
for z in [-2,0,2,4,6]: add_cube('GridH',(0,3.70,z),(5.6,0.03,0.008),neon)

# camera target and 3D hex mark
bpy.ops.object.empty_add(type='PLAIN_AXES', location=(0,0,1.6))
ring_root=bpy.context.object
R=1.55
verts=[(R*cos(pi/6+i*pi/3),-0.18,1.6+R*sin(pi/6+i*pi/3)) for i in range(6)]
for i in range(6):
    a=Vector(verts[i]); b=Vector(verts[(i+1)%6])
    curve=bpy.data.curves.new('Hex segment','CURVE'); curve.dimensions='3D'; curve.bevel_depth=0.055; curve.bevel_resolution=4
    spl=curve.splines.new('POLY'); spl.points.add(1); spl.points[0].co=(*a,1); spl.points[1].co=(*b,1)
    obj=bpy.data.objects.new('Hex segment',curve); bpy.context.collection.objects.link(obj); obj.data.materials.append(neon); obj.parent=ring_root
# dot
bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=.22, location=(0,-0.2,1.6)); dot=bpy.context.object; dot.data.materials.append(white); dot.parent=ring_root

# image cards from online gallery
cards=[]
for name,loc,rz in [('002.jpg',(-2.7,0.35,1.25),math.radians(-12)),('14155.webp',(0,0.0,1.25),math.radians(0)),('14810.webp',(2.7,0.35,1.25),math.radians(12))]:
    card=add_card('Gallery card '+name,os.path.join(IMG_DIR,name),loc,size=(2.6,3.9),rot_z=rz); cards.append(card)
# parent cards to empty for parallax
bpy.ops.object.empty_add(type='PLAIN_AXES', location=(0,0,1.25)); cards_root=bpy.context.object
for c in cards: c.parent=cards_root

# text layer
label=add_text('PROMPT GALLERY',(0,-0.35,5.0),0.48,white,0.012)
count=add_text('7,531',(0,-0.35,4.35),0.72,neon,0.014)
sub=add_text('AI IMAGES / PROMPTS',(0,-0.35,3.78),0.25,white,0.008)
for t in (label,count,sub): t.parent=ring_root

# lighting
bpy.ops.object.light_add(type='AREA', location=(0,-4,6)); key=bpy.context.object; key.data.energy=900; key.data.shape='DISK'; key.data.size=6; point_camera(key,(0,0,1.5))
bpy.ops.object.light_add(type='AREA', location=(5,-1,2)); fill=bpy.context.object; fill.data.energy=650; fill.data.color=(0.35,0.65,1.0); fill.data.size=4; point_camera(fill,(0,0,1.5))
bpy.ops.object.light_add(type='AREA', location=(-5,0,2)); rim=bpy.context.object; rim.data.energy=500; rim.data.color=(0.5,1.0,0.2); rim.data.size=3; point_camera(rim,(0,0,1.5))

# animation: fast beat-driven parallax and camera push
for f in [1,30,60,90,120,150,180]:
    scene.frame_set(f)
    beat=(f%15)/15
    ring_root.rotation_euler[1]=math.radians(-8)+math.radians(5)*math.sin(f/15*pi)
    ring_root.rotation_euler[2]=math.radians(2)*math.sin(f/7.5)
    ring_root.scale=(1+0.035*math.sin(f/15*pi),)*3
    ring_root.keyframe_insert('rotation_euler',frame=f); ring_root.keyframe_insert('scale',frame=f)
    cards_root.rotation_euler[1]=math.radians(3)*math.sin(f/18)
    cards_root.location.x=0.14*math.sin(f/15*pi)
    cards_root.location.z=1.25+0.08*math.sin(f/15*pi)
    cards_root.keyframe_insert('rotation_euler',frame=f); cards_root.keyframe_insert('location',frame=f)
    cam.location.x=0.45*math.sin(f/45); cam.location.y=-14+0.7*math.sin(f/90); cam.location.z=1.0+0.25*math.sin(f/60)
    point_camera(cam,(0,0,1.6)); cam.keyframe_insert('location',frame=f); cam.keyframe_insert('rotation_euler',frame=f)

# Blender uses smooth keyframe interpolation by default for this camera move.

# Eevee emission materials provide the glow without a compositor dependency.

# save and render
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'blender-gallery-3d.blend'))
bpy.ops.render.render(animation=True)
