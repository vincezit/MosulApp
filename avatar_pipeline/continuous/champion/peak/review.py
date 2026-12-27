"""Save editable peak detail keys and a Cycles proof from each approved master."""
import sys,bpy,math,numpy as np
from pathlib import Path
from mathutils import Matrix
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parents[1]))
import studio
studio.ROOT=root
sex=sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=str(root.parent/'finish'/(sex+'.blend')))
bpy.context.preferences.filepaths.save_version=0
o=bpy.data.objects['Champion_'+sex]
m=o.data
d=np.load('/tmp/peak-art-'+sex+'.npz')
base=np.load('/tmp/peak-source-'+sex+'.npz')['base']
def bind(slot,low):
    drv=slot.driver
    var=drv.variables.new();var.name='level';var.type='SINGLE_PROP'
    var.targets[0].id_type='KEY';var.targets[0].id=m.shape_keys
    var.targets[0].data_path='key_blocks["Development"].value'
    t=f'max(0,(level-{low})/(1-{low}))'
    drv.expression=f'{t}*{t}*(3-2*{t})'
for key,kind,threshold in [('Definition','relief',.36),('Vascularity','vascular',.56)]:
    k=o.shape_key_add(name=key,from_mix=False)
    k.data.foreach_set('co',(base+d[kind]).astype('f').ravel())
    bind(k.driver_add('value'),threshold)
mat=m.materials[0]
nodes=mat.node_tree.nodes
bs=nodes.get('Principled BSDF')
link=mat.node_tree.links.new
prev=bs.inputs['Base Color'].links[0].from_socket
for pop,level,attrname in [(1+d['shade'],.36,'DefinitionTone'),(1-.13*d['vein'],.56,'VeinTone')]:
    m.attributes.new(attrname,'FLOAT','POINT').data.foreach_set('value',pop.astype('f').ravel())
    attr=nodes.new('ShaderNodeAttribute');attr.attribute_name=attrname
    mul=nodes.new('ShaderNodeMixRGB');mul.blend_type='MULTIPLY'
    bind(mul.inputs[0].driver_add('default_value'),level)
    link(prev,mul.inputs[1]);link(attr.outputs['Fac'],mul.inputs[2])
    mul.location=(bs.location.x,0);attr.location=(bs.location.x-100,-240)
    bs.location.x+=340;prev=mul.outputs[0]
link(prev,bs.inputs['Base Color'])
for node in nodes:
    if node.type=='MIX_RGB' and node.blend_type=='MULTIPLY' and not node.inputs[2].is_linked:
        node.inputs[2].default_value=(.74*.74,.676*.74,.62*.74,1.)
rough=nodes.new('ShaderNodeVertexColor');rough.layer_name='Pigment'
separate=nodes.new('ShaderNodeSeparateColor')
link(rough.outputs[0],separate.inputs[0])
value=nodes.new('ShaderNodeMapRange')
value.inputs[1].default_value=.03;value.inputs[2].default_value=.13
value.inputs[3].default_value=.84;value.inputs[4].default_value=.49
link(separate.outputs[0],value.inputs[0]);link(value.outputs[0],bs.inputs['Roughness'])
# Pack both height fields in the .blend. The blue channel is height in
# millimetres. Use reference-pose coordinates fixed to Blender points.
m.attributes.new('DetailUV','FLOAT_VECTOR','POINT').data.foreach_set('vector',np.column_stack((d['uv'],np.zeros(len(base)))).astype('f').ravel())
m.attributes.new('DetailMask','FLOAT','POINT').data.foreach_set('value',d['front'].astype('f').ravel())
uv=nodes.new('ShaderNodeAttribute');uv.attribute_name='DetailUV';uv.location=(-1050,-1000)
mask=nodes.new('ShaderNodeAttribute');mask.attribute_name='DetailMask';mask.location=(-1050,-1250)
def heightfield(suffix,low,scale,row):
    tex=nodes.new('ShaderNodeTexImage');tex.location=(-800,row)
    tex.image=bpy.data.images.load(str(root/'maps'/(sex+suffix+'.png')))
    tex.image.colorspace_settings.name='Non-Color'
    tex.image.pack()
    link(uv.outputs['Vector'],tex.inputs['Vector'])
    channel=nodes.new('ShaderNodeSeparateColor');channel.location=(-470,row)
    link(tex.outputs['Color'],channel.inputs[0])
    strength=nodes.new('ShaderNodeMath');strength.operation='MULTIPLY';strength.location=(-240,row)
    link(channel.outputs[2],strength.inputs[0])
    bind(strength.inputs[1].driver_add('default_value'),low)
    result=nodes.new('ShaderNodeMath');result.operation='MULTIPLY';result.location=(0,row)
    link(strength.outputs[0],result.inputs[0]);result.inputs[1].default_value=scale
    return result.outputs[0]
vein=heightfield('',.56,1.39,-850)
fibre=heightfield('-fibres',.36,-.91,-1250)
height=nodes.new('ShaderNodeMath');height.operation='ADD';height.location=(200,-850)
link(vein,height.inputs[0]);link(fibre,height.inputs[1])
bump=nodes.new('ShaderNodeBump');bump.location=(450,-850)
link(mask.outputs['Fac'],bump.inputs['Strength'])
bump.inputs['Distance'].default_value=.001
link(height.outputs[0],bump.inputs['Height'])
link(bump.outputs['Normal'],bs.inputs['Normal'])
m.update()
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(root/(sex+'.blend')),compress=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
for i,(level,angle) in enumerate([(.6,0),(1,0),(1,37),(1,180)]):
    with bpy.data.libraries.load(str(root/(sex+'.blend'))) as (old,new):
        new.objects=[n for n in old.objects if n.startswith(('Champion_','Eyes_','Hair_','Brows_'))]
    for o in new.objects:
        bpy.context.scene.collection.objects.link(o)
        if o.name.startswith('Champion_'):o.data.shape_keys.key_blocks['Development'].value=level
        o.location=Matrix.Rotation(math.radians(angle),3,'Z')@o.location
    studio.place(new.objects,i,4,angle,.946)
studio.render(sex,1.855 if sex=='male' else 1.68,4,.946,864,7)
