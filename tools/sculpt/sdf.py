"""볼륨 조각 엔진: 왼쪽 반신(x>=0)의 부호거리장(SDF)에 근육을 하나씩 더하고 대칭 복사"""
import numpy as np
from numba import njit, prange
import math

@njit(cache=True)
def _smin(a, b, k):
    if k <= 0: return a if a < b else b
    h = max(k - abs(a - b), 0.0) / k
    return (a if a < b else b) - h * h * k * 0.25

@njit(cache=True)
def _elld(x, y, z, a, b, c):
    k0 = math.sqrt((x/a)**2 + (y/b)**2 + (z/c)**2)
    if k0 < 1e-6: return -min(a, b, c)
    k1 = math.sqrt((x/(a*a))**2 + (y/(b*b))**2 + (z/(c*c))**2)
    d = k0 * (k0 - 1.0) / k1
    m = -min(a, b, c)
    return d if d > m else m

@njit(cache=True, parallel=True)
def strand(F, o, h, P, N, W, T, k, mode, lo, hi):
    """타원 단면을 곡선을 따라 쓸어 만든 근육. mode 0=합치기 1=파내기"""
    n = P.shape[0]
    for i in prange(lo[0], hi[0]):
        x = o[0] + i*h
        for j in range(lo[1], hi[1]):
            y = o[1] + j*h
            for l in range(lo[2], hi[2]):
                z = o[2] + l*h
                best = 1e9
                for s in range(n-1):
                    ax, ay, az = P[s]; bx, by, bz = P[s+1]
                    dx, dy, dz = bx-ax, by-ay, bz-az
                    L2 = dx*dx+dy*dy+dz*dz
                    t = ((x-ax)*dx+(y-ay)*dy+(z-az)*dz)/L2
                    t = 0.0 if t < 0 else (1.0 if t > 1 else t)
                    qx, qy, qz = x-ax-t*dx, y-ay-t*dy, z-az-t*dz
                    w = W[s]+(W[s+1]-W[s])*t; th = T[s]+(T[s+1]-T[s])*t
                    if qx*qx+qy*qy+qz*qz > (max(w, th)+best+0.02)**2 and best < 1e8: continue
                    L = math.sqrt(L2); tx, ty, tz = dx/L, dy/L, dz/L
                    nx = N[s,0]+(N[s+1,0]-N[s,0])*t; ny = N[s,1]+(N[s+1,1]-N[s,1])*t; nz = N[s,2]+(N[s+1,2]-N[s,2])*t
                    q = nx*tx+ny*ty+nz*tz
                    nx -= q*tx; ny -= q*ty; nz -= q*tz
                    m = math.sqrt(nx*nx+ny*ny+nz*nz)+1e-12
                    nx /= m; ny /= m; nz /= m
                    cx, cy, cz = ty*nz-tz*ny, tz*nx-tx*nz, tx*ny-ty*nx
                    d = _elld(qx*cx+qy*cy+qz*cz, qx*nx+qy*ny+qz*nz, qx*tx+qy*ty+qz*tz, w, th, min(w, th))
                    if d < best: best = d
                if mode == 0: F[i,j,l] = _smin(F[i,j,l], best, k)
                else: F[i,j,l] = -_smin(-F[i,j,l], best, k)

@njit(cache=True, parallel=True)
def ellipsoid(F, o, h, C, A, r, k, mode, lo, hi, pw):
    for i in prange(lo[0], hi[0]):
        x = o[0]+i*h-C[0]
        for j in range(lo[1], hi[1]):
            y = o[1]+j*h-C[1]
            for l in range(lo[2], hi[2]):
                z = o[2]+l*h-C[2]
                u = x*A[0,0]+y*A[0,1]+z*A[0,2]; v = x*A[1,0]+y*A[1,1]+z*A[1,2]; w = x*A[2,0]+y*A[2,1]+z*A[2,2]
                if pw == 2.0: d = _elld(u, v, w, r[0], r[1], r[2])
                else:
                    au, av, aw = abs(u)/r[0], abs(v)/r[1], abs(w)/r[2]
                    q = (au**pw+av**pw)**(1/pw); q = math.sqrt(q*q+aw*aw)
                    d = _elld(u, v, w, r[0], r[1], r[2]); d = max(-min(r[0], r[1], r[2]), (q-1)*min(r[0], r[1], r[2])) if q < 1.6 else max(d, 0.0)
                if mode == 0: F[i,j,l] = _smin(F[i,j,l], d, k)
                else: F[i,j,l] = -_smin(-F[i,j,l], d, k)

@njit(cache=True, parallel=True)
def loft(F, o, h, tab, y0, dy, k, lo, hi):
    """y축 방향 단면(반폭 W, 앞 zf, 뒤 zb, 지수 n)"""
    m = tab.shape[0]
    for j in prange(lo[1], hi[1]):
        y = o[1]+j*h
        t = (y-y0)/dy; tc = min(max(t, 0.0), m-1.001); a = int(tc); f = tc-a
        W = tab[a,0]*(1-f)+tab[a+1,0]*f; zf = tab[a,1]*(1-f)+tab[a+1,1]*f
        zb = tab[a,2]*(1-f)+tab[a+1,2]*f; n = tab[a,3]*(1-f)+tab[a+1,3]*f
        zc = 0.5*(zf+zb); D = 0.5*(zf-zb)
        over = max(max(-t, t-(m-1)), 0.0)*dy
        for i in range(lo[0], hi[0]):
            x = abs(o[0]+i*h)
            for l in range(lo[2], hi[2]):
                z = abs(o[2]+l*h-zc)
                u = x/W; v = z/D
                q = (u**n+v**n)**(1/n)
                if q < 1e-4: d = -min(W, D)
                else:
                    gx = (u/q)**(n-1)/W; gz = (v/q)**(n-1)/D
                    d = (q-1)/math.sqrt(gx*gx+gz*gz)
                if over > 0: d = math.sqrt(max(d,0)**2+over**2) if d > 0 else over
                F[i,j,l] = _smin(F[i,j,l], d, k)

@njit(cache=True, parallel=True)
def brush(F, o, h, P, W, A, lo, hi):
    """점토 브러시: 표면 위 선을 따라 부드럽게 붙이거나(+) 파냄(-)"""
    n = P.shape[0]
    for i in prange(lo[0], hi[0]):
        x = o[0]+i*h
        for j in range(lo[1], hi[1]):
            y = o[1]+j*h
            for l in range(lo[2], hi[2]):
                z = o[2]+l*h
                best = 0.0
                for s in range(n-1):
                    dx, dy, dz = P[s+1,0]-P[s,0], P[s+1,1]-P[s,1], P[s+1,2]-P[s,2]
                    L2 = dx*dx+dy*dy+dz*dz+1e-12
                    t = ((x-P[s,0])*dx+(y-P[s,1])*dy+(z-P[s,2])*dz)/L2
                    t = 0.0 if t < 0 else (1.0 if t > 1 else t)
                    qx, qy, qz = x-P[s,0]-t*dx, y-P[s,1]-t*dy, z-P[s,2]-t*dz
                    w = W[s]+(W[s+1]-W[s])*t; q = (qx*qx+qy*qy+qz*qz)/(w*w)
                    if q < 1:
                        v = (A[s]+(A[s+1]-A[s])*t)*(1-q)**2
                        if abs(v) > abs(best): best = v
                F[i,j,l] -= best

@njit(cache=True)
def samp(F, o, h, x, y, z):
    fx = (abs(x)-o[0])/h; fy = (y-o[1])/h; fz = (z-o[2])/h
    nx, ny, nz = F.shape
    if fx < 0: fx = 0.0
    if fx >= nx-1.001 or fy < 0 or fy >= ny-1.001 or fz < 0 or fz >= nz-1.001: return 0.05
    i, j, l = int(fx), int(fy), int(fz); a, b, c = fx-i, fy-j, fz-l
    c00 = F[i,j,l]*(1-a)+F[i+1,j,l]*a; c10 = F[i,j+1,l]*(1-a)+F[i+1,j+1,l]*a
    c01 = F[i,j,l+1]*(1-a)+F[i+1,j,l+1]*a; c11 = F[i,j+1,l+1]*(1-a)+F[i+1,j+1,l+1]*a
    return (c00*(1-b)+c10*b)*(1-c)+(c01*(1-b)+c11*b)*c

@njit(cache=True)
def grad(F, o, h, x, y, z, e):
    gx = samp(F,o,h,x+e,y,z)-samp(F,o,h,x-e,y,z); gy = samp(F,o,h,x,y+e,z)-samp(F,o,h,x,y-e,z); gz = samp(F,o,h,x,y,z+e)-samp(F,o,h,x,y,z-e)
    m = math.sqrt(gx*gx+gy*gy+gz*gz)+1e-12
    return gx/m, gy/m, gz/m

@njit(cache=True, parallel=True)
def render(F, o, h, H, W, cx, cy, scale, az, el, L, Lc):
    img = np.zeros((H, W)); dep = np.full((H, W), 1e9)
    ca, sa, ce, se = math.cos(az), math.sin(az), math.cos(el), math.sin(el)
    f = (-sa*ce, -se, -ca*ce); r = (ca, 0.0, -sa); u = (-sa*se, ce, -ca*se)
    for py in prange(H):
        for px in range(W):
            a = (px-W/2)*scale; b = (H/2-py)*scale
            X = cx[0]+r[0]*a+u[0]*b-f[0]*1.2; Y = cx[1]+r[1]*a+u[1]*b-f[1]*1.2; Z = cx[2]+r[2]*a+u[2]*b-f[2]*1.2
            t = 0.0; hit = False
            for s in range(260):
                d = samp(F, o, h, X+f[0]*t, Y+f[1]*t, Z+f[2]*t)
                if d < 0.0002: hit = True; break
                t += max(d*0.7, 0.0008)
                if t > 2.4: break
            if not hit: continue
            x, y, z = X+f[0]*t, Y+f[1]*t, Z+f[2]*t
            n = grad(F, o, h, x, y, z, 1.2*h)
            ao = 0.0; w = 0.5
            for s in range(1, 6):
                e = 0.007*s; ao += w*max(0.0, e-samp(F,o,h,x+n[0]*e,y+n[1]*e,z+n[2]*e))/e; w *= 0.7
            ao = max(0.25, 1-0.75*ao)
            c = 0.10*ao*(1+n[1]*0.5)
            for q in range(L.shape[0]):
                lx = r[0]*L[q,0]+u[0]*L[q,1]-f[0]*L[q,2]; ly = r[1]*L[q,0]+u[1]*L[q,1]-f[1]*L[q,2]; lz = r[2]*L[q,0]+u[2]*L[q,1]-f[2]*L[q,2]
                nl = max(0.0, n[0]*lx+n[1]*ly+n[2]*lz)
                hx, hy, hz = lx-f[0], ly-f[1], lz-f[2]; m = math.sqrt(hx*hx+hy*hy+hz*hz)
                sp = max(0.0, (n[0]*hx+n[1]*hy+n[2]*hz)/m)**40
                c += Lc[q]*(nl*ao+0.25*sp*ao)
            img[py,px] = c; dep[py,px] = t
    return img, dep

def cat(pts, m=10):
    P = np.asarray(pts, float); n = len(P)
    if n == 1: return P
    if n == 2: m = max(m, 4)
    Q = np.vstack([2*P[0]-P[1], P, 2*P[-1]-P[-2]]); out = []
    for i in range(1, n):
        for t in np.linspace(0, 1, m, endpoint=False):
            p0, p1, p2, p3 = Q[i-1], Q[i], Q[i+1], Q[i+2]
            out.append(0.5*(2*p1+(p2-p0)*t+(2*p0-5*p1+4*p2-p3)*t*t+(3*p1-p0-3*p2+p3)*t**3))
    out.append(P[-1]); return np.array(out)

class Sculpt:
    def __init__(s, h, lo=(-0.012, -0.012, -0.21), hi=(0.74, 1.90, 0.27)):
        s.h = h; s.o = np.array(lo, float); s.o[0] = -4*h
        s.n = np.ceil((np.array(hi)-s.o)/h).astype(int)+1
        s.F = np.full(s.n, 0.05, np.float32)
        s.log = []
    def box(s, a, b, pad):
        lo = np.clip(np.floor((a-pad-s.o)/s.h).astype(int), 0, s.n); hi = np.clip(np.ceil((b+pad-s.o)/s.h).astype(int)+1, 0, s.n)
        return lo, hi
    def strand(s, name, pts, k=0.012, cut=False, m=8):
        """pts: (pos3, normal3, halfwidth, halfthick)"""
        A = np.array([[*p[0], *p[1], p[2], p[3]] for p in pts], float); C = cat(A, m)
        P, N, W, T = C[:, :3].copy(), C[:, 3:6].copy(), np.maximum(C[:, 6], .0015).copy(), np.maximum(C[:, 7], .0015).copy()
        r = max(W.max(), T.max()); lo, hi = s.box(P.min(0), P.max(0), r+k+0.012)
        strand(s.F, s.o, s.h, P, N, W, T, k, int(cut), lo, hi); s.log.append(name)
    def ell(s, name, c, r, k=0.012, cut=False, A=None, pw=2.0):
        A = np.eye(3) if A is None else np.asarray(A, float); r = np.asarray(r, float); c = np.asarray(c, float)
        R = r.max()*(1.25 if pw != 2 else 1); lo, hi = s.box(c, c, R+k+0.012)
        ellipsoid(s.F, s.o, s.h, c, A, r, k, int(cut), lo, hi, pw); s.log.append(name)
    def loft(s, name, rows, k=0.012, dy=0.004):
        R = np.array(rows, float); R = R[np.argsort(R[:, 0])]
        from scipy.interpolate import PchipInterpolator
        ys = np.arange(R[0, 0], R[-1, 0]+dy/2, dy); tab = np.stack([PchipInterpolator(R[:, 0], R[:, i])(ys) for i in range(1, 5)], 1)
        lo, hi = s.box(np.array([-1, R[0, 0], -1]), np.array([1, R[-1, 0], 1]), .04)
        loft(s.F, s.o, s.h, tab, ys[0], dy, k, lo, hi); s.log.append(name)
    def hit(s, p, d, start=.35):
        """바깥에서 안쪽(-d)으로 쏴서 표면 위치를 찾음"""
        p = np.asarray(p, float); d = np.asarray(d, float)/np.linalg.norm(d); t = start
        while t > -.1:
            v = samp(s.F, s.o, s.h, *(p+d*t))
            if v < 0.0003: return p+d*t
            t -= max(v*.6, .0006)
        return p
    def brush(s, name, pts, m=6):
        """pts: (표면점, 폭, 높이) 높이<0 이면 홈"""
        C = cat(np.array([[*p[0], p[1], p[2]] for p in pts], float), m)
        if len(C) == 1: C = np.vstack([C, C+[1e-5, 0, 0, 0, 0]])
        lo, hi = s.box(C[:, :3].min(0), C[:, :3].max(0), C[:, 3].max())
        brush(s.F, s.o, s.h, C[:, :3].copy(), C[:, 3].copy(), C[:, 4].copy(), lo, hi); s.log.append(name)
    def smooth(s, sig, mask=None):
        from scipy.ndimage import gaussian_filter
        g = int(round(-s.o[0]/s.h)); F = s.F.copy()
        F[:g] = F[2*g:g:-1]  # 대칭면 너머 채우기
        G = gaussian_filter(F, sig/s.h, truncate=3)
        s.F = (G if mask is None else F+(G-F)*mask).astype(np.float32)
        s.F[:g] = s.F[2*g:g:-1]
    def group(s, name, k=.01, sig=.004, fill=0.0):
        """근육 묶음: 따로 만든 뒤 부드럽게 다듬고 몸에 합침"""
        from contextlib import contextmanager
        @contextmanager
        def ctx():
            main = s.F; s.F = np.full(s.n, 0.05, np.float32)
            yield
            if sig > 0: s.smooth(sig)
            if fill > 0: s.close(.03, fill); s.smooth(sig*.7)
            G = s.F; d = np.abs(main-G); h = np.maximum(k-d, 0)/k
            s.F = (np.minimum(main, G)-h*h*k*.25).astype(np.float32)
        return ctx()
    def skin(s, sig, amt, mask=None):
        """피부: 근육 사이 깊은 골을 흐린 표면 높이까지 amt 비율로 메움 (볼록한 곳은 유지)"""
        F0 = s.F; s.smooth(sig); G = s.F
        d = np.minimum(0, G-F0)*amt
        s.F = (F0+(d if mask is None else d*mask)).astype(np.float32)
    def close(s, R, amt, mask=None, sig=1.6):
        """피하지방/피부층: 반지름 R 구를 굴려 근육 사이를 잇는 막을 만들고, 골을 amt 비율만큼 그 막 쪽으로 메움"""
        from scipy.ndimage import distance_transform_edt as edt
        F = s.F; h = s.h; g = int(round(-s.o[0]/h)); pad = int(R/h)+3
        idx = np.where(F < 0); lo = np.maximum(np.array([i.min() for i in idx])-pad, 0); hi = np.minimum(np.array([i.max() for i in idx])+pad+1, s.n)
        lo[0] = g; f = F[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]
        f = np.concatenate([f[pad:0:-1], f], 0)
        d = edt(f > 0).astype(np.float32)*h; e = edt(d < R).astype(np.float32)*h
        C = (R-e)[pad:]
        G = np.full(s.n, .05, np.float32); G[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]] = C; G[:g] = G[2*g:g:-1]
        F0 = s.F; s.F = G; s.smooth(sig*h); G = s.F+.0006
        dlt = np.minimum(0, G-F0)*(amt if mask is None else amt*mask)
        s.F = (F0+dlt).astype(np.float32)
    def coords(s):
        return [s.o[a]+np.arange(s.n[a])*s.h for a in range(3)]
    def view(s, az, el=0, c=(0, .95, 0), H=1000, W=560, size=1.95):
        L = np.array([[-.55, .65, .55], [.75, .35, .35], [0., .3, -.9]], float); L /= np.linalg.norm(L, axis=1)[:, None]
        im, d = render(s.F, s.o, s.h, H, W, np.array(c, float), 0., size/H, math.radians(az), math.radians(el), L, np.array([.75, .3, .5]))
        im = np.clip(im, 0, 1)**(1/2.0); im[d > 1e8] = .07
        return (im*255).astype(np.uint8)
