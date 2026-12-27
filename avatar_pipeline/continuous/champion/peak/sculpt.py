"""Surface sculpt for the top of the training range, in millimetres.
The atlas supplies sub-vertex vein crests. All attachments use the reference
pose so surface details move with the skin instead of sliding through space.
"""
import numpy as np,sys
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix,diags
from scipy.ndimage import map_coordinates, gaussian_filter
from PIL import Image
from pathlib import Path
src=Path(__file__).resolve().parent
sys.path.insert(0,str(src.parent))
from muscles import names
from fibres import fibres
sex=sys.argv[-1]
fem=sex=='female'
r=.912 if fem else 1.
d=np.load('/tmp/peak-source-'+sex+'.npz')
peak=d['peak']*1000/r
faces=d['faces']
a,b=np.vstack((d['edges'],d['edges'][:,::-1])).T
M=diags(1/np.bincount(a))@coo_matrix((np.ones(len(a)),(a,b)),shape=(len(peak),)*2).tocsr()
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
X,y,z=peak.T
x=abs(X)
s=np.sign(X)
n=unit(smooth(normals(peak),4))
skin=ramp(d['color'][:,0],.115,.245)
arm=band(z,945,1009,1444,1525)*ramp(x,202,252)
torso=band(z,1081,1118,1509,1547)
legs=band(z,187,276,700,765)
mask=np.maximum.reduce([arm,torso,legs])*skin
mask*=1-.96*bell(x,192,39)*bell(z,1286,63)
mask*=1-.74*bell(z,526,49)
front=ramp(-n[:,1],.00,.67)
back=ramp(n[:,1],.07,.72)
# Add volume between tendons. Thin the superficial layer along grooves,
# with separate falloffs for the joints and front/back of the shoulder.
soft=smooth(peak,5)
fine=dot(soft-smooth(soft,14),n)
mid=dot(soft-smooth(soft,58),n)
low=dot(soft-smooth(soft,146),n)
fold=np.clip(.53*fine+.19*mid-.056*low,-1.45,1.15)
belly=(2.55*bell(x,285,53)*bell(z,1304,63)+2.25*bell(x,248,62)*bell(z,1449,61)+
       2.6*bell(x,147,66)*bell(z,674,71)+1.4*bell(x,183,70)*bell(z,350,68))
if not fem:
    belly+=front*2.85*bell(z,1392,67)*bell(x,111,76)
cut=np.zeros(len(x))
# Lower serratus slips, paired with the external oblique.
for j in range(3):
    line=1274-23*j+.52*(x-120)+.00092*(x-119)**2
    cut-=bell(z,line,5.6)*band(x,69,106,140,177)*(1.12-.13*j)
# Deltoid fibre groups, biceps/brachialis boundary and vastus medialis.
u=x-.33*(z-1439)-9*np.sin((z-1398)*.024)
for j,pos in enumerate([209,229,249,277,300]):
    cut-=bell(u,pos,4.6+j*.27)*band(z,1352,1396,1466,1522)*(.72 if j%2 else .5)
cut-=1.4*bell(x,320-.28*(z-1280)+5*np.sin((z-1260)*.05),8.6)*band(z,1222,1252,1311,1375)
cut-=1.12*bell(x,95+.42*(z-580)+11*np.sin((z-607)*.015),8.3)*band(z,558,618,710,762)
cut-=1.3*bell(x,189+.18*(z-627)+5*np.sin(z*.032),8)*band(z,579,638,711,776)
# Do not stamp a six-pack on the back. Follow the actual spinal and scapular grooves.
rear=-.88*bell(x,11+3*np.cos(z*.034),7)*band(z,1069,1146,1406,1501)
rear-=1.4*bell(z,1352-.41*(x-111)+9*np.sin(x*.038),8.5)*band(x,53,92,151,186)
relief=(belly+fold+front*cut+rear*back)*mask*(.81 if fem else 1.)
# Estimate contact shadows from neighbouring surface, then apply a second
# soft, broader band to emphasize the separation around muscle bellies.
ao=smooth(np.load('/tmp/peak-ao-'+sex+'.npy'),4)
recess=np.maximum(0,-.8*fine-.19*mid)
shade=np.clip(.12*np.tanh(mid/4.4)-np.maximum(ao-.044,0)*.65-.068*recess,-.41,.10)
shade+=.045*(front*cut+rear*back)
shade=mask*(.84 if fem else 1.)*np.clip(shade,-.45,.115)
# The paths below are in frontal reference-pose millimetres. Each width
# is the local e-folding radius. Cubic interpolation carries a branch
# smoothly through its junction. Crest height falls off toward both tips.
W,H=1024,1536
atlas=np.zeros((H,W),float)
def vessel(points,radius,height,side,region='arm',branch=False):
    p=np.asarray(points,float)
    if fem and region=='arm':
        p[:,0]-=np.interp(p[:,1],[920,1080,1220,1330,1480],[15,17,20,21,16])
    if region=='arm':
        p[:,0]+=side*(np.sin(p[:,1]*.031)*3.3+np.cos(p[:,1]*.049)*1.57)
    if region=='pec' and side<0:
        p[:,1]+=np.interp(p[:,0],[66,90,120,143,158,195],[-6,-11,6,1,6,0])
        p[:,0]+=6*np.cos(p[:,1]*.08)
        height*=.72
    if region=='leg':
        p[:,0]+=side*(np.sin(p[:,1]*.042)*5+3)
    p[:,0]*=side
    p+=[512,-100]
    t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    total=t[-1]
    tt=np.linspace(0,total,max(12,int(total*3)))
    curve=CubicSpline(t,p,bc_type='natural')(tt)
    lo=np.floor(curve.min(0)-15).astype(int);hi=np.ceil(curve.max(0)+15).astype(int)
    a,b=lo;c,e=hi
    v,u=np.mgrid[b:e,a:c]
    dist,j=cKDTree(curve).query(np.stack((u,v),axis=-1))
    w=tt[j]/total
    radius*=.9 if fem else 1.
    taper=ramp(w,0,.14 if branch else .11)*ramp(w,1,.91 if not branch else .81)
    width=radius*(.68+.32*taper)*(.97+.08*np.sin(w*22+side)+.035*np.cos(w*55))
    profile=bell(dist,0,width)
    local=height*(.84 if fem else 1.)*taper*(.91+.09*np.cos(17*w+side))*profile
    atlas[b:e,a:c]=np.maximum(atlas[b:e,a:c],local)
for side in [-1,1]:
    def vein(p,r,h,region='arm',branch=False):vessel(p,r,h,side,region,branch)
    # Cephalic vein and its deltopectoral continuation.
    vein([(189,1496),(204,1467),(218,1441),(226,1411),(238,1395),(263,1382),
          (277,1362),(287,1337),(293,1319),(294,1291),(309,1263),(329,1238),
          (346,1216),(354,1194),(361,1174),(375,1151),(380,1128),(381,1096),
          (374,1064),(377,1039),(370,1005),(368,965)],4.76,1.05)
    vein([(309,1265),(317,1254),(316,1236),(311,1225),(312,1206),(323,1181),
          (330,1164),(339,1151),(343,1126),(351,1111),(355,1081),(350,1057),(351,1035),
          (343,1010),(346,979)],3.28,.83)
    vein([(284,1176),(296,1152),(307,1136),(314,1118),(327,1090),(333,1065),
          (344,1044),(350,1022)],2.8,.66,branch=True)
    vein([(335,1158),(351,1145),(359,1127),(372,1117),(380,1094)],2.35,.67,branch=True)
    vein([(299,1302),(314,1318),(321,1344),(318,1364),(306,1383)],3.05,.73,branch=True)
    vein([(259,1388),(251,1410),(253,1422),(242,1452),(244,1479)],2.32,.56,branch=True)
    if side==1:
        vein([(358,1178),(370,1179),(386,1168),(395,1167)],2.52,.62,branch=True)
        vein([(278,1363),(267,1347),(265,1323),(256,1306),(250,1281)],2.3,.57,branch=True)
    else:
        vein([(312,1248),(300,1239),(286,1233),(274,1218)],2.56,.64,branch=True)
        vein([(318,1351),(333,1345),(342,1330),(361,1322)],2.6,.59,branch=True)
    # Smaller superficial branches over the thighs and upper chest.
    vein([(179,765),(166,733),(161,711),(148,684),(148,654),(132,620),
          (126,597),(110,578),(109,552)],3.68,.78,'leg')
    vein([(149,679),(169,661),(178,644),(195,633),(211,609)],2.34,.52,'leg',True)
    vein([(129,459),(145,413),(154,389),(158,353),(171,321),(170,283),(190,221)],2.61,.44,'leg')
    if not fem:
        vein([(198,1452),(176,1440),(157,1427),(140,1428),(121,1420),(112,1404),
              (90,1393),(66,1393)],2.51,.60,'pec')
        vein([(151,1426),(143,1440),(120,1452),(112,1467)],1.9,.38,'pec',True)
atlas=gaussian_filter(atlas,.62)
# The physical relief carries the broad base. The atlas channels hold the
# finer slope vector and a subtle chromatic mask in the uppermost dermis.
grooves=fibres(W,H,fem)
vf=ramp(-n[:,1],.06,.53)*skin
vf*=np.maximum(arm+legs,front*band(z,1360,1390,1488,1510))
vf=np.clip(vf,0,1)
uv=np.stack([z-100,X+512])
vessel_height=map_coordinates(gaussian_filter(atlas,1.75),uv,order=1)*vf
raise_mm=1.38*vessel_height
dz,dx=np.gradient(-grooves)
grain=np.stack([128+dx*470,128+dz*470,grooves*255],axis=-1)
Image.fromarray(np.rint(grain.clip(0,255)).astype('uint8')).save(src/'maps'/(sex+'-fibres.png'))
az,ax=np.gradient(atlas)
packed=np.clip(np.stack([128+ax*470,128+az*470,atlas*255],axis=-1),0,255)
Image.fromarray(np.rint(packed).astype('uint8')).save(src/'maps'/(sex+'.png'))
# Per-vertex regional activation for late-stage definition. Keep the arm
# controls independent of the global stance change, including the armpit.
w=np.zeros((len(names),len(peak)))
def add(k,value): w[names.index(k)]+=value
an=ramp(x,180,254)*band(z,888,931,1514,1578)
cap=ramp(z,1310,1427); elbow=ramp(z,1152,1252)
f=ramp(y,91,-33)
add('forearms',an*(1-elbow)); add('biceps',an*elbow*(1-cap)*f);add('triceps',an*elbow*(1-cap)*(1-f))
lat=ramp(x,222,308)
add('side_delt',an*cap*lat)
add('front_delt',an*cap*(1-lat)*f);add('rear_delt',an*cap*(1-lat)*(1-f))
top=ramp(z,1245,1356);ch=ramp(z,1404,1530);side=ramp(x,55,147)
add('traps',(1-an)*ch)
add('chest',(1-an)*f*top*(1-ch))
add('core',(1-an)*f*(1-top)*(1-side))
add('obliques',(1-an)*f*(1-top)*side)
add('rhomboids',(1-an)*(1-f)*top*(1-ch)*(1-side))
add('lats',(1-an)*(1-f)*(1-ch)*side)
add('erectors',(1-an)*(1-f)*(1-top)*(1-side))
lower=ramp(z,850,751)
w*=1-lower
knee=ramp(z,425,570)
add('quads',lower*knee*f);add('hamstrings',lower*knee*(1-f));add('calves',lower*(1-knee))
# Retain a continuous transition across individual activation boundaries.
for row in w:row[:]=smooth(row,5)
w/=np.maximum(1.e-12,w.sum(0))
ids=d['ids']
# Include a neutral border so UVs remain continuous at the last active triangle.
inner=mask>.0001
active=np.where((inner | ((M@inner)>0))[ids])[0]
w[:,~inner]=0
vertex=ids[active]
# One record per active GLB vertex, omitting all hair, face, hands and garments.
# glTF frame is X,Z,-Y relative to Blender.
normal=n[:,[0,2,1]]*[1,1,-1]
data=np.column_stack([ids*0+np.arange(len(ids)),normal[ids],relief[ids]*r*.001,raise_mm[ids]*r*.001,
    shade[ids], (X[ids]+512.5)/W,(z[ids]-99.5)/H,vf[ids]])[active]
records=np.column_stack((data,w[:,vertex].T)).astype('<f4')
with open(src/'maps'/(sex+'.bin'),'wb') as out:
    out.write(np.array([1,len(ids),records.shape[1],len(records)],'<u4').tobytes())
    records.tofile(out)
np.savez('/tmp/peak-art-'+sex,relief=relief[:,None]*n*r*.001,vascular=raise_mm[:,None]*n*r*.001,
         w=w.astype('f'),shade=shade,vein=vessel_height,uv=np.stack([(X+512.5)/W,1-(z-99.5)/H],1),front=vf*inner)
print(sex,len(active),'vertices', 'vein height',round(raise_mm.max(),3),'mm','shade',np.percentile(shade,[1,5,50,95]))
