"""Refine the two endpoints without changing the existing UVs or topology.
All sculpt dimensions below are metres in the common reference pose.
"""
import numpy as np
from scipy.sparse import coo_matrix,diags
import sys
sex=sys.argv[-1]
fem=sex=='female'
r=.912 if fem else 1.
d=np.load('/tmp/transfer-'+sex+'.npz')
peak=d['peak']/r
lean=d['base']/r
faces=d['faces']
edges=d['edges']
a,b=np.vstack((edges,edges[:,::-1])).T
m=coo_matrix((np.ones(len(a)),(a,b)),shape=(len(peak),)*2).tocsr()
M=diags(1/np.bincount(a))@m
def smooth(p,it):
    for _ in range(it):p=p+.65*(M@p-p)
    return p
def ramp(x,a,b):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)
def band(x,a,b,c,d):return ramp(x,a,b)*ramp(x,d,c)
def bell(x,c,w):return np.exp(-((x-c)/w)**2)
def tri(p):
    u,v,w=p[faces].transpose(1,0,2)
    return np.cross(v-u,w-u)
def unit(p):return p/np.maximum(np.linalg.norm(p,axis=1)[:,None],1.e-12)
def normals(p):
    n=tri(p)
    return unit(np.column_stack([sum(np.bincount(ids,col) for ids in faces.T) for col in n.T]))
def dot(a,b):return (a*b).sum(1)
def field(v):return abs(v[:,0]),v[:,1],v[:,2],np.sign(v[:,0])

x,y,z,side=field(peak)
arm=ramp(x,.185,.236)*ramp(z,.906,.98)
body=band(z,.11,.21,1.523,1.59)*ramp(x,.309,.282)+band(z,.935,1.025,1.48,1.56)*ramp(x,.282,.309)
body*=1-.88*bell(x,.194,.05)*bell(z,1.299,.065)
shorts=band(z,.73,.789,1.07,1.10)*(1-arm)
front=ramp(y,.023,-.05)
n=unit(smooth(normals(peak),4))
# Recover the small ridges lost during voxel fusion by projecting only
# signed surface displacement. Reject fingers, cloth and interior triangles.
sample=d['pts']/r
distance=np.linalg.norm(sample-peak,axis=1)
transfer=dot(sample-peak,n)*ramp(distance,.005,.0015)
transfer=smooth(transfer,2)*body
p=peak+n*transfer[:,None]*.88
n=unit(smooth(normals(p),4))
# Multi-scale sculpt. Retain the tendons while rounding convex bellies and
# pressing into inter-muscular grooves. Suppress the voxel grid frequency.
p1=smooth(p,3)
fine=dot(p1-smooth(p1,15),n)
broad=dot(p1-smooth(p1,85),n)
contrast=np.clip((fine-.12*broad)*.94+broad*.32,-.0031,.0026)
strength=body*(1-.65*shorts)*(.57 if fem else .72)
belly=(bell(z,1.307,.073)*bell(x,.302,.066)*1.13+
       bell(z,1.458,.065)*bell(x,.281,.066)+
       bell(z,.665,.079)*bell(x,.16,.089)*.8+
       bell(z,.352,.096)*bell(x,.179,.075)*.44+
       bell(z,1.392,.069)*bell(x,.12,.08)*(.12 if fem else .72))
relief=contrast*strength+.008*belly
# Shoulder head divisions follow the deltoid sweep. Fan pectoral fibres
# from the humeral insertion and recess the centre of the sternum.
cap=band(z,1.356,1.402,1.495,1.53)*band(x,.184,.221,.309,.349)
flow=x-.014*bell(z,1.475,.056)-.30*(z-1.42)
detail=-.00135*(bell(flow,.227,.006)+.88*bell(flow,.262,.005)+.46*bell(flow,.282,.004))*cap
if not fem:
    fan=band(x,.012,.044,.165,.209)*band(z,1.337,1.362,1.48,1.512)
    fibre=z-.24*(x-.12)-1.441+.016*bell(x,.105,.078)
    for i in [-2,-.77,.25,1.52,2.1]:
        strand=fibre-i*(.025-.093*x)-.0025*np.cos(x*41+i*2)
        detail+=fan*(-.00051*bell(strand,0,.0045)+.00024*bell(strand,.006,.006))
    detail-=.0026*bell(x,0,.009)*band(z,1.316,1.374,1.48,1.52)
    detail-=.00135*bell(x,0,.007)*band(z,1.094,1.136,1.281,1.36)
# Separate the outside quadriceps head along the femur.
detail-=.0021*bell(x,.184+.33*(z-.644),.010)*band(z,.544,.626,.727,.774)
detail-=.0017*bell(x,.125-.29*(z-.617),.008)*band(z,.528,.582,.661,.743)
# Reinstate the paired neck tendons and clavicle, formerly lost at the neck cap.
def collar(v):
    u,depth,h,s=field(v)
    front=ramp(depth,.026,-.011)
    tendon=bell(u,.017+.42*(h-1.49),.011)*band(h,1.49,1.529,1.578,1.61)
    clavicle=bell(h,1.491+.029*np.sin(u*15),.011)*band(u,.005,.038,.128,.187)
    notch=bell(u,0,.016)*bell(h,1.512,.021)
    return front*(.0095*tendon+.0058*clavicle-.004*notch)
# Give the biceps a convex centre, taper its outer margin into the brachialis.
line=x-.327+.26*(z-1.29)
detail+=band(z,1.218,1.256,1.34,1.384)*(.0043*bell(line,-.054,.031)-.0028*bell(line,.001,.011))
sculpt=p+n*(relief+detail*front)[:,None]
# Protect garment edges and knotted drawstrings at both endpoints.
protect=band(z,.696,.762,1.072,1.107)*(1-arm)
if fem: protect=np.maximum(protect,band(z,1.214,1.257,1.322,1.36)*ramp(x,.232,.184))
sculpt+=protect[:,None]*(peak-sculpt)
sculpt[:,1]-=collar(p)*.81
# Sweep the lats out from the waist, leaving clearance for forearm motion.
flank=bell(x,.154,.052)*bell(z,1.235,.093)*ramp(x,.210,.17)
sculpt[:,0]+=side*(.010 if fem else .022)*flank
# Open out the back of the V taper down to the rib attachments.
lat=bell(z,1.235,.124)*ramp(x,.063,.168)*ramp(x,.228,.176)*ramp(y,-.005,.117)
sculpt[:,0]+=side*(.012 if fem else .022)*lat
sculpt[:,1]+=.011*lat
sculpt[:,0]+=side*.008*bell(z,1.269,.107)*ramp(x,.17,.248)
sculpt[:,0]+=side*.006*bell(z,1.433,.103)*ramp(x,.136,.261)
sculpt[:,2]+=.011*bell(z,1.537,.071)*bell(x,.129,.076)
# Smooth the trap insertions on each side of the clavicle.
trap=bell(z,1.547,.043)*bell(x,.127,.067)
sculpt+=trap[:,None]*(smooth(sculpt,16)-sculpt)*.88
# Develop a straight diagonal from the lowest lat insertion to the teres.
waist=bell(z,1.129,.085)*ramp(x,.095,.15)*ramp(x,.215,.184)
sculpt[:,0]-=.009*waist*side
if not fem:
    sculpt[:,1]-=.0042*front*bell(z,1.375,.054)*bell(x,.115,.074)
    sculpt[:,2]-=.007*front*bell(z,1.34,.056)*bell(x,.116,.089)
    sculpt[:,0]+=side*.004*ramp(x,.222,.313)*bell(z,1.267,.067)
# Preserve tendon lines without projecting voxel chatter onto the kneecaps.
knee=bell(z,.535,.066)
sculpt+=knee[:,None]*(smooth(sculpt,12)-sculpt)*.66
# Lift the axillary vault of the lean body and release the upper arm from
# the torso. Blend the displacement into the front and back folds.
base=lean.copy()
u,horiz,t,s=field(lean)
pit=bell(u,.139,.083)*bell(t,1.302,.119)
lift=pit*(.078 if not fem else .067)*(.24+.76*bell(horiz,.048,.077))
base[:,2]+=lift
base[:,0]+=s*(.010*bell(t,1.28,.094)*bell(u,.112,.036)-.013*bell(t,1.26,.135)*bell(u,.184,.038))
base[:,0]-=s*.016*bell(t,1.30,.105)*ramp(u,.192,.241)
base[:,0]-=s*.014*bell(t,1.116,.132)*ramp(u,.13,.212)
# Slightly taper above the elbow and reveal the brachioradialis below.
base[:,0]+=s*.004*bell(t,1.282,.06)*ramp(u,.184,.236)
base[:,0]-=s*.006*bell(t,1.174,.059)*ramp(u,.17,.221)
base[:,0]+=s*.008*bell(t,1.071,.058)*np.tanh((u-.224)*42)*ramp(u,.146,.185)
base[:,0]-=s*.008*bell(t,.909,.083)*ramp(u,.177,.235)
# Restore the pectoral and anterior axillary folds on the light frame.
chest=ramp(horiz,.012,-.039)*bell(t,1.372,.064)
base[:,1]-=.005*chest*bell(u,.084,.051)
base[:,1]+=.003*chest*bell(u,.151,.02)
base[:,1]-=collar(base)*.78
# Flatten the lean chest where the pec meets the front of the shoulder.
if not fem:
    mask=bell(t,1.355,.087)*ramp(horiz,.024,-.029)*ramp(u,.175,.094)
    target=-.076+.013*bell(u,.122,.041)-.006*bell(t,1.405,.051)
    base[:,1]+=.51*mask*(target-base[:,1])
    base[:,1]-=.006*ramp(horiz,.014,-.023)*bell(t,1.265,.04)*bell(u,.102,.049)
base[:,0]+=s*.003*bell(t,1.444,.063)*ramp(u,.144,.222)
base+=((smooth(base,28)-base)*pit[:,None])*.88
# Small lean abdominal and rib landmarks.
base[:,1]-=ramp(horiz,.014,-.032)*(.003*bell(u,.033,.026)*band(t,1.06,1.118,1.226,1.309)+.003*bell(u,.092,.032)*bell(t,1.254,.033))
# Match the darker local reference, keeping a continuous change into the
# face and hands. Chromatic variation comes from the full-size source map.
colors=d['color'].copy()
skin=ramp(colors[:,0],.06,.31)*ramp(z,1.61,1.541)
rgb=d['rgb'].astype(float)
value=rgb@np.array([.50,.36,.14])
valid=ramp(value,.28,.385)
micro=(value-smooth(value,4))*valid
chroma=(rgb-smooth(rgb,14))*valid[:,None]
shade=np.clip(.86*micro[:,None]+.48*chroma,-.049,.035)
colors[:,:3]+=skin[:,None]*shade*.48
if not fem:
    # Preserve the small areola without magnifying its border at maximum.
    ring=bell(x,.123,.021)*bell(z,1.359,.018)*front
    colors[:,:3]+=ring[:,None]*(np.array([.417,.242,.169])-colors[:,:3])*.48
    # Subtle lower rib definition, carried into the serratus at maximum.
    for i in range(3):
        curve=1.258-.025*i+.43*(u-.093)
        base[:,1]-=.0021*ramp(horiz,.018,-.016)*bell(u,.101,.027)*bell(t,curve,.011)
    base[:,1]-=.0032*bell(u,.037,.023)*ramp(horiz,.01,-.029)*bell(t,1.174,.062)
colors[:,:3]*=1-skin[:,None]*[.266,.29,.298]
# Store local occlusion separately so it follows the actual muscle controls.
grooves=np.minimum(0,.61*broad+.98*fine)
occlusion=np.clip(1+grooves*40,.60,1)
occlusion=1+(occlusion-1)*body
colors[:,:3]*=(1-.09*shorts)[:,None]
# The folded cloth and the axillary vault rotate a long way. Project
# nearly edge-on triangles back into the positive area half-space.
ref=tri(sculpt)
normal=unit(ref)
threshold=dot(normal,ref)*.036
active=np.arange(len(faces))
for _ in range(60):
    ids=faces[active]
    a,b,c=base[ids].transpose(1,0,2)
    area=dot(np.cross(b-a,c-a),normal[active])
    active=active[area<threshold[active]]
    if not len(active):break
    ids=faces[active]
    a,b,c=base[ids].transpose(1,0,2)
    nn=normal[active]
    g=np.stack([np.cross(b-c,nn),np.cross(c-a,nn),np.cross(a-b,nn)],axis=1)
    amount=(threshold[active]*1.36-dot(np.cross(b-a,c-a),nn))/(g*g).sum((1,2))
    np.add.at(base,ids,.54*amount[:,None,None]*g)
    touched=np.zeros(len(base),bool);touched[ids]=True
    active=np.where(touched[faces].any(axis=1))[0]
for name,v in [('lean',base),('trained',sculpt)]:
    flips=dot(tri(v),tri(sculpt))<=0
    print(name,flips.sum(),v[faces[flips,0]][:6].round(4),flush=True)
np.savez('/tmp/finish-'+sex,base=base*r,peak=sculpt*r,color=colors,occlusion=occlusion.astype('f'))
