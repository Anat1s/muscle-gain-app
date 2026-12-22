import numpy as np, math
from sdf import Sculpt, loft, _smin
from numba import njit, prange
@njit(cache=True, parallel=True)
def legtube(F, o, h, tab, y0, dy, k, grow):
    """반바지 다리통: y마다 중심 c, 반폭 W, 앞 zf, 뒤 zb"""
    m = tab.shape[0]
    for j in prange(F.shape[1]):
        y = o[1]+j*h; t = (y-y0)/dy
        tc = min(max(t, 0.0), m-1.001); a = int(tc); f = tc-a
        c = tab[a,0]*(1-f)+tab[a+1,0]*f; W = tab[a,1]*(1-f)+tab[a+1,1]*f+grow; zf = tab[a,2]*(1-f)+tab[a+1,2]*f+grow; zb = tab[a,3]*(1-f)+tab[a+1,3]*f-grow
        over = max(max(-t, t-(m-1)), 0.0)*dy
        if over > .03: continue
        zc = .5*(zf+zb); D = .5*(zf-zb); n = 2.35
        for i in range(F.shape[0]):
            u = abs(o[0]+i*h-c)/W
            for l in range(F.shape[2]):
                v = abs(o[2]+l*h-zc)/D; q = (u**n+v**n)**(1/n)
                if q < 1e-4: d = -min(W, D)
                else: d = (q-1)/math.sqrt(((u/q)**(n-1)/W)**2+((v/q)**(n-1)/D)**2)
                if over > 0: d = max(d, over)
                F[i,j,l] = _smin(F[i,j,l], d, k)
def tabl(rows, dy=.004):
    from scipy.interpolate import PchipInterpolator
    R = np.array(sorted(rows), float); ys = np.arange(R[0,0], R[-1,0]+dy/2, dy)
    return np.stack([PchipInterpolator(R[:,0], R[:,i])(ys) for i in range(1, R.shape[1])], 1), R[0,0], dy
TOP, HEM = 1.094, .657
def build(body):
    s = Sculpt.__new__(Sculpt); s.o = body.o.copy(); s.h = body.h; s.n = body.n; s.log = []
    s.F = np.full(s.n, .05, np.float32)
    s.loft('shorts hip', [[1.13, .1560, .1080, -.0860, 2.3], [1.10, .1575, .1080, -.0900, 2.3], [1.06, .1660, .1090, -.0990, 2.3], [1.03, .1800, .1130, -.1140, 2.3], [.99, .1920, .1170, -.1310, 2.3], [.95, .1975, .1190, -.1420, 2.3], [.90, .2030, .1170, -.1430, 2.3], [.85, .2050, .1100, -.1300, 2.2], [.82, .1950, .0980, -.1150, 2.1]], k=.01)
    leg, y0, dy = tabl([[.98, .090, .050, .070, -.090], [.94, .100, .085, .098, -.122], [.90, .104, .100, .110, -.134], [.85, .109, .105, .114, -.132], [.78, .1155, .1090, .117, -.127], [.72, .1240, .1105, .117, -.123], [.60, .1320, .1100, .116, -.119]])
    legtube(s.F, s.o, s.h, leg, y0, dy, .030, 0.)
    s.smooth(.005)
    # 몸보다 항상 바깥
    k = .012; G = body.F-.0055; hh = np.maximum(k-np.abs(s.F-G), 0)/k; Y = s.coords()[1]
    near = ((Y > .60) & (Y < 1.14))[None, :, None]
    s.F = np.where(near, np.minimum(s.F, G)-hh*hh*k*.25, s.F).astype(np.float32); s.smooth(.004)
    return s
def cut(s, outer):
    """허리선·밑단을 자르고 다리 구멍을 파냄"""
    X, Y, Z = s.coords(); YY = Y[None, :, None].astype(np.float32); ZZ = Z[None, None, :].astype(np.float32); XX = X[:, None, None].astype(np.float32)
    hem = HEM+.006*np.clip((XX-.03)/.2, 0, 1)**2; top = TOP+.004*np.clip(XX/.16, 0, 1)**2-.05*ZZ*0
    F = np.maximum(np.maximum(s.F, hem-YY), YY-top)
    cav = np.maximum(np.maximum(outer+.0058, YY-(HEM+.10)), (HEM-.02)-YY)  # 다리통 안쪽
    F = np.maximum(F, -cav)
    # 옆트임
    sl = np.maximum((np.abs(ZZ+.004)-(.0045*np.clip((HEM+.050-YY)/.05, 0, 1)+.0002)), np.maximum(YY-(HEM+.05), .17-XX))
    F = np.maximum(F, -sl)
    s.F = F.astype(np.float32); s.smooth(.0012); return s
