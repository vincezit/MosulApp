import os,sys,numpy as np
from pathlib import Path
from mathutils.bvhtree import BVHTree
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parent))
from muscles import targets,ramp,contract,names
sex=sys.argv[-1]
d=np.load('/tmp/peak-source-'+sex+'.npz')
art=np.load('/tmp/peak-art-'+sex+'.npz')
base=d['base'];peak=d['peak'];faces=d['faces']
ds=targets(base,peak,sex=='female',d['edges'],True)
relief,veins,weights=art['relief'],art['vascular'],art['w']
def normals(p):
    u,v,w=p[faces].transpose(1,0,2)
    return np.cross(v-u,w-u)
ref=normals(peak)
def verify(label,v,amount=1.):
    raw=base+sum(ds['muscle_'+k]*s for k,s in zip(names,v))
    w=v@weights
    p=raw+relief*ramp(w,.36,1)[:,None]+veins*ramp(w,.56,1)[:,None]*amount
    assert np.isfinite(p).all()
    if v.max()<=.36:assert np.array_equal(p,raw)
    bad=np.flatnonzero((ref*normals(p)).sum(1)<=0)
    tree=BVHTree.FromPolygons(p.tolist(),faces.tolist(),all_triangles=True)
    intersections=[a for a,b in tree.overlap(tree) if a<b and not set(faces[a]).intersection(faces[b])]
    points=peak[faces[intersections or bad[:3].tolist(),0]].round(3)
    print(sex,label,len(bad),'flips',len(intersections),'intersections',points[:4].tolist(),flush=True)
    return len(intersections)+len(bad)
count=0
for name,profile in contract['diagnosticProfiles'].items():
    count+=verify(name,np.array([profile.get(k,profile['all']) for k in names]))
for k,e in zip(names,np.eye(len(names))):
    count+=verify(k,e)
    count+=verify('except_'+k,1-e)
rng=np.random.default_rng(42)
for i in range(10):count+=verify('mixed'+str(i),rng.integers(2,size=len(names)))
count+=verify('no_veins',np.ones(len(names)),0.)
assert not count
