"""Sample the original high-resolution bodies on our uninterrupted topology."""
import sys, bpy, numpy as np
from pathlib import Path
from mathutils.bvhtree import BVHTree
root=Path(__file__).resolve().parents[1]
sex=sys.argv[-1]
female = sex=='female'
bpy.ops.wm.open_mainfile(filepath=str(root/(sex+'.blend')))
m=bpy.data.objects['Champion_'+sex].data
def coords(key):
    v=np.empty((len(m.vertices),3),'f')
    m.shape_keys.key_blocks[key].data.foreach_get('co',v.ravel())
    return v.astype(float)
base=coords('Basis')
peak=coords('Development')
m.calc_loop_triangles()
faces=np.empty((len(m.loop_triangles),3),'i')
m.loop_triangles.foreach_get('vertices', faces.ravel())
edges=np.empty((len(m.edges),2),'i')
m.edges.foreach_get('vertices',edges.ravel())
color=np.empty((len(peak),4),'f')
m.color_attributes['Pigment'].data.foreach_get('color',color.ravel())
src=root.parents[1]
file=src/'female/raw_trellis2_pbr/step_10.glb' if female else src/'hd_trellis2_masters/male_step_10.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(file))
o=max(bpy.context.selected_objects,key=lambda o:len(o.data.vertices) if o.type=='MESH' else 0)
bpy.context.view_layer.objects.active=o
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
mesh=o.data
mesh.calc_loop_triangles()
v=np.empty((len(mesh.vertices),3),'f');mesh.vertices.foreach_get('co',v.ravel())
if np.ptp(v[:,1])>np.ptp(v[:,2])*1.2:v=v[:,[0,2,1]]*[1,1,-1]
v=v-(v.max(0)+v.min(0))*.5
v[:,2]-=v[:,2].min()
v*= (.35867 if female else .41861)/v[:,0].max()
print('source',len(v),v.min(0),v.max(0),flush=True)
f=np.empty((len(mesh.loop_triangles),3),'i');mesh.loop_triangles.foreach_get('vertices',f.ravel())
tree=BVHTree.FromPolygons(v.tolist(),f.tolist(),all_triangles=True)
idx=[];pts=[]
for pt in peak:
    c,_,i,_=tree.find_nearest(pt);idx.append(i);pts.append(c[:])
pts=np.array(pts)
print('distance percentiles',np.percentile(np.linalg.norm(pts-peak,axis=1),[10,25,50,80]),flush=True)
tex=next(n.image for n in mesh.materials[0].node_tree.nodes if n.type=='TEX_IMAGE' and n.image.colorspace_settings.name=='sRGB')
w,h=tex.size
pic=np.empty(h*w*4,'f');tex.pixels.foreach_get(pic)
pic=pic.reshape(h,w,4)
loops=np.empty((len(f),3),'i');mesh.loop_triangles.foreach_get('loops',loops.ravel())
uv=np.empty((len(mesh.loops),2),'f');mesh.uv_layers.active.data.foreach_get('uv',uv.ravel())
a,b,c=v[f[idx]].astype(float).transpose(1,0,2)
norm=np.cross(b-a,c-a)
norm/=np.maximum(1e-22,(norm*norm).sum(1))[:,None]
def weight(x,y):return (np.cross(x-pts,y-pts)*norm).sum(1)
bary=np.column_stack([weight(b,c),weight(c,a),weight(a,b)])
u,t=np.mod((uv[loops[idx]]*bary[:,:,None]).sum(1),1).T
rgb=pic[(t*h).astype(int),(u*w).astype(int),:3].copy()
print('color',np.percentile(rgb,[10,20,50,80,95],axis=0))
np.savez('/tmp/transfer-'+sex,base=base,peak=peak,edges=edges,faces=faces,color=color,pts=pts,rgb=rgb)
