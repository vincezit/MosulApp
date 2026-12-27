"""Generate shallow, fan-shaped fascicle grooves in reference-pose coordinates."""
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates

def fibres(width,height,female):
    z,u=np.mgrid[100:100+height,-width//2:width//2]
    x=np.abs(u)
    rng=np.random.default_rng(128 if female else 57)
    def noise(sigma):
        v=gaussian_filter(rng.normal(size=x.shape),sigma)
        return v/v.std()
    def ramp(v,a,b):
        t=np.clip((v-a)/(b-a),0,1)
        return t*t*(3-2*t)
    def band(v,a,b,c,d):return ramp(v,a,b)*ramp(v,d,c)
    # Stretch band-limited noise along each fan. Vary length and depth
    # along fibres, with wider soft valleys between groups of fascicles.
    grooves=np.zeros(x.shape)
    warp=1.5*noise(22)+.42*noise(7)
    exposure=np.clip(.88+.21*noise(13),.18,1.3)
    def fan(along,across,mask,amount):
        uv=[across+warp,along]
        coarse=map_coordinates(noise((2.8,27)),uv,order=1,mode='wrap')
        fine=map_coordinates(noise((1.05,16)),uv,order=1,mode='wrap')
        grooves[:]+=mask*amount*(.54*np.maximum(0,coarse+.45)+.25*np.maximum(0,fine+.35))
    if not female:
        # Pectoral fibres converge towards the humerus.
        fan(x,400+(z-1441+.13*(171-x)+.00085*(171-x)**2)*144/(237-.93*x.clip(0,210)),
            band(x,6,36,152,191)*band(z,1342,1387,1463,1493),.40)
    a=x+(17 if female else 0)
    fan(z,380+(a-247-.32*(z-1439)-9*np.sin((z-1398)*.024))*110/(110+.3*(z.clip(1340,1540)-1439)),
        band(a,175,214,287,323)*band(z,1356,1391,1466,1517),.41)
    fan(z,a+320+.38*(z-1310)+.0017*(z-1310)**2,
        band(a,223,258,332,359)*band(z,1227,1264,1329,1364),.25)
    fan(z,500+x-.28*(z-625)+.0012*(z-645)**2,
        band(x,49,94,208,239)*band(z,539,596,695,740),.32)
    return gaussian_filter(grooves*exposure,.55)*(.84 if female else 1.)
