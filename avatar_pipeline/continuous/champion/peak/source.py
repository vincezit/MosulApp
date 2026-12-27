"""Extract the approved topology and the corresponding vertex IDs in the app pack."""
import sys, bpy, numpy as np, struct, json
from pathlib import Path
src=Path(__file__).resolve().parents[1]/'finish'
sex=sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=str(src/(sex+'.blend')))
m=bpy.data.objects['Champion_'+sex].data
def coords(key):
    v=np.empty((len(m.vertices),3),'f')
    m.shape_keys.key_blocks[key].data.foreach_get('co',v.ravel())
    return v.astype(float)
m.calc_loop_triangles()
faces=np.empty((len(m.loop_triangles),3),'i')
m.loop_triangles.foreach_get('vertices', faces.ravel())
edges=np.empty((len(m.edges),2),'i')
m.edges.foreach_get('vertices',edges.ravel())
color=np.empty((len(m.vertices),4),'f')
m.color_attributes['Pigment'].data.foreach_get('color',color.ravel())
with open(src/'packs'/(sex+'.glb'),'rb') as f:
    f.seek(12)
    size,tag=struct.unpack('<II',f.read(8))
    gltf=json.loads(f.read(size))
    f.read(8)
    raw=f.read()
mesh=next(m for m in gltf['meshes'] if m['name']=='Champion')
def attr(name):
    key=mesh['primitives'][0]['attributes'][name]
    acc=gltf['accessors'][key]
    view=gltf['bufferViews'][acc['bufferView']]
    assert acc['componentType']==5126 and 'byteStride' not in view
    return np.frombuffer(raw,'<f4',view['byteLength']//4,view.get('byteOffset',0))
ids=attr('_SOURCEID').astype(int)
base=coords('Basis')
assert np.max(abs(base[ids][:,[0,2,1]]*[1,1,-1]-attr('POSITION').reshape(-1,3)))<1.e-6
np.savez('/tmp/peak-source-'+sex,base=base,peak=coords('Development'),edges=edges,faces=faces,color=color,ids=ids)
