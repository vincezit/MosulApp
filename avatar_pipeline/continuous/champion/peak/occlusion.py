"""Near-field ambient occlusion sampled on the original sculpt.
Fibonacci sphere depth views, cosine weighted and limited to local occluders.
"""
import numpy as np,sys
from scipy.ndimage import maximum_filter
d=np.load('/tmp/peak-source-'+sys.argv[-1]+'.npz')
p=d['peak']
p[:,2]-=.95
f=d['faces']
a,b,c=p[f].transpose(1,0,2)
n=np.cross(b-a,c-a)
n=np.column_stack([sum(np.bincount(ids,col) for ids in f.T) for col in n.T])
n/=np.maximum(1.e-12,np.linalg.norm(n,axis=1)[:,None])
# Include triangle centres to prevent light leaks through coarser quads.
q=np.vstack([p,(a+b+c)/3])
ao=weight=np.zeros(len(p))
for i in range(104):
    z=(i+.5)/52-1
    t=i*2.39996323
    v=np.array([np.sqrt(1-z*z)*np.cos(t),np.sqrt(1-z*z)*np.sin(t),z])
    u=np.array([-np.sin(t),np.cos(t),0])
    x,y,h=(q@np.array([u,np.cross(v,u),v]).T).T
    X,Y=[np.rint((coord-coord.min())/.003).astype(int) for coord in [x,y]]
    depth=np.full((X.max()+1,Y.max()+1),-10.,'f')
    np.maximum.at(depth,(X,Y),h)
    dz=(maximum_filter(depth,3)[X[:len(p)],Y[:len(p)]]-h[:len(p)])
    w=np.maximum(0,n@v)
    bias=.0045/np.maximum(w,.15)
    occ=np.clip((dz-bias)*180,0,1)*np.clip((.158-dz)/.086,0,1)
    ao=ao+w*occ
    weight=weight+w
np.save('/tmp/peak-ao-'+sys.argv[-1],ao/weight)
print(sys.argv[-1],np.percentile(ao/weight,[10,50,80,95,99]),flush=True)
