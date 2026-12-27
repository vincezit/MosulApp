"""Preserve original face deltas. Rebase all keys on the revised lean surface."""
from pathlib import Path
import numpy as np,bpy,sys
root=Path(__file__).resolve().parent
sex=sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=str(root.parent/(sex+'.blend')))
bpy.context.preferences.filepaths.save_version=0
d=np.load('/tmp/finish-'+sex+'.npz')
o=bpy.data.objects['Champion_'+sex];m=o.data
def put(data,points):data.foreach_set('co',points.astype('f').ravel())
old=np.empty_like(d['base'],dtype='f')
keys=m.shape_keys.key_blocks
keys['Basis'].data.foreach_get('co',old.ravel())
for k in keys[2:]:
    p=np.empty_like(old)
    k.data.foreach_get('co',p.ravel())
    put(k.data,d['base']+(p-old))
put(keys['Basis'].data,d['base']);put(m.vertices,d['base'])
put(keys['Development'].data,d['peak'])
m.color_attributes['Pigment'].data.foreach_set('color',d['color'].ravel())
m.attributes.new('_cavity','FLOAT','POINT').data.foreach_set('value',d['occlusion'])
m.update()
mat=m.materials[0]
nodes=mat.node_tree.nodes
bs=nodes.get('Principled BSDF')
bs.inputs['Roughness'].default_value=.55
link=mat.node_tree.links.new
prev=bs.inputs['Base Color'].links[0].from_socket
attr=nodes.new('ShaderNodeAttribute');attr.attribute_name='_cavity'
mul=nodes.new('ShaderNodeMixRGB');mul.blend_type='MULTIPLY'
link(prev,mul.inputs[1]);link(attr.outputs['Fac'],mul.inputs[2])
link(mul.outputs[0],bs.inputs['Base Color'])
bs.location.x+=400
attr.location=(0,-200);mul.location=(45,70)
driver=mul.inputs[0].driver_add('default_value').driver
var=driver.variables.new();var.name='level';var.type='SINGLE_PROP'
var.targets[0].id_type='KEY';var.targets[0].id=m.shape_keys
var.targets[0].data_path='key_blocks["Development"].value'
driver.expression='level'
bpy.ops.wm.save_as_mainfile(filepath=str(root/(sex+'.blend')),compress=True)
