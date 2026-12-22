"""근육 지도: 완성된 mannequin.glb의 정점마다 가장 가까운 근육을 찾아 models/muscles.bin 으로 저장
(정점 하나에 1바이트 = NAMES 의 순번, 0은 근육 아님. 몸 정점 다음에 반바지 정점)
실행: python tools/sculpt/muscles.py   (numpy, numba, scipy 필요)"""
import json, os, struct, sys
import numpy as np
from contextlib import nullcontext
import body
from body import S, Ad, Ao, HJ, Ld
from sdf import cat
HERE = os.path.dirname(os.path.abspath(__file__)); GLB = sys.argv[1] if len(sys.argv) > 1 else HERE+'/../../models/mannequin.glb'
OUT = os.path.join(os.path.dirname(GLB), 'muscles.bin')
# js/demo/muscles.js 의 MUSCLE_IDS 와 순서가 같아야 함
NAMES = ['', 'traps', 'midback', 'lats', 'lowback', 'neckFront', 'neckBack', 'upperChest', 'chest', 'abs', 'obliques', 'serratus',
         'frontDelt', 'sideDelt', 'rearDelt', 'biceps', 'brachialis', 'triceps', 'forearmFlex', 'forearmExt',
         'glutes', 'gluteMed', 'quads', 'hams', 'adductors', 'calves', 'shins']
RULE = [  # (조각 이름의 앞부분, 근육)
    ('erector', 'lowback'), ('latissimus', 'lats'), ('teres', 'rearDelt'), ('infraspinatus', 'midback'), ('rhomboid', 'midback'),
    ('trapezius lower', 'midback'), ('trapezius middle', 'traps'), ('trapezius', 'traps'), ('neck column', 'neckBack'), ('sternocleido', 'neckFront'), ('larynx', 'neckFront'),
    ('pectoralis major: clav', 'upperChest'), ('pectoralis', 'chest'), ('rectus abdominis', 'abs'), ('serratus', 'serratus'), ('external oblique', 'obliques'),
    ('gluteus med', 'gluteMed'), ('gluteus max', 'glutes'), ('gluteal fold', 'glutes'), ('deltoid anterior', 'frontDelt'), ('deltoid lateral', 'sideDelt'), ('deltoid posterior', 'rearDelt'),
    ('biceps long', 'biceps'), ('biceps short', 'biceps'), ('brachialis', 'brachialis'), ('triceps', 'triceps'), ('brachioradialis', 'brachialis'),
    ('extensor carpi', 'forearmExt'), ('extensor digitorum longus', 'shins'), ('extensor digitorum', 'forearmExt'), ('flexor', 'forearmFlex'), ('palmaris', 'forearmFlex'),
    ('adductors', 'adductors'), ('vastus', 'quads'), ('rectus femoris', 'quads'), ('sartorius', 'adductors'), ('biceps femoris', 'hams'), ('semitend', 'hams'),
    ('tibialis', 'shins'), ('peroneus', 'calves'), ('gastroc', 'calves'), ('soleus', 'calves'),
    # 근육이 아닌 곳 (힘줄·뼈·머리·손발)
    ('patella', ''), ('tibial tub', ''), ('fat pad', ''), ('tibia', ''), ('achilles', ''), ('olecranon', ''), ('cranium', ''), ('face', ''), ('ear', ''),
    ('wrist', ''), ('palm', ''), ('medial condyle', ''), ('lateral condyle', ''), ('ulna head', ''), ('ankle', ''), ('medial mal', ''), ('lateral mal', '')]
class Rec:
    """조각 명령을 실행하지 않고 근육 모양만 기록"""
    def __init__(s, h): s.items = []; s.log = []
    def add(s, name, C):
        for p, m in RULE:
            if name.startswith(p): s.items.append((NAMES.index(m), name, C)); return
    def strand(s, name, pts, k=.012, cut=False, m=8):
        s.add(name, cat(np.array([[*p[0], *p[1], p[2], p[3]] for p in pts], float), m))
    def ell(s, name, c, r, k=.012, cut=False, A=None, pw=2.):
        A = np.eye(3) if A is None else np.asarray(A, float); s.add(name, (np.asarray(c, float), A, np.asarray(r, float)))
    def loft(s, name, *a, **k): pass
    def group(s, *a, **k): return nullcontext()
def elld(q, r):
    k0 = np.sqrt(((q/r)**2).sum(-1)); k1 = np.sqrt(((q/r**2)**2).sum(-1))+1e-12
    return np.maximum(np.where(k0 < 1e-6, -r.min(-1), k0*(k0-1)/k1), -r.min(-1))
def dist(C, V):
    if isinstance(C, tuple): c, A, r = C; return elld((V-c)@A.T, np.broadcast_to(r, V.shape))
    best = np.full(len(V), 9.)
    for a, b in zip(C[:-1], C[1:]):
        d = b[:3]-a[:3]; L2 = d@d
        if L2 < 1e-12: continue
        t = np.clip((V-a[:3])@d/L2, 0, 1); q = V-a[:3]-t[:, None]*d; T = d/np.sqrt(L2)
        n = a[3:6]+(b[3:6]-a[3:6])*t[:, None]; n = n-(n@T)[:, None]*T; n /= np.linalg.norm(n, axis=1)[:, None]+1e-12; c = np.cross(np.broadcast_to(T, n.shape), n)
        w = np.maximum(a[6]+(b[6]-a[6])*t, .0015); h = np.maximum(a[7]+(b[7]-a[7])*t, .0015)
        best = np.minimum(best, elld(np.stack([(q*c).sum(1), (q*n).sum(1), q@T], 1), np.stack([w, h, np.minimum(w, h)], 1)))
    return best
def load(path):
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; J = json.loads(d[20:20+n]); B = d[28+n:]
    def acc(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; T = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5126: np.float32}[a['componentType']]
        c = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]; st = v.get('byteStride', c*T().nbytes)//T().nbytes
        return np.frombuffer(B, T, a['count']*st, v['byteOffset']).reshape(-1, st)[:, :c]
    sk = J['skins'][0]; Q = np.array(J['nodes'][sk['joints'][0]]['matrix']).reshape(4, 4).T@acc(sk['inverseBindMatrices'])[0].reshape(4, 4).T
    return [((acc(m['primitives'][0]['attributes']['POSITION'])/32767)*Q[0, 0]+Q[:3, 3], acc(m['primitives'][0]['indices']).ravel().reshape(-1, 3)) for m in J['meshes']]
def main():
    body.Sculpt = Rec; rec = body.build(); meshes = load(GLB); out = []
    V = meshes[0][0].copy(); V[:, 0] = np.abs(V[:, 0])
    D = np.full((len(NAMES), len(V)), 9.)
    for i, name, C in rec.items: D[i] = np.minimum(D[i], dist(C, V))
    lab = D.argmin(0); near = D.min(0)
    s = (V-S)@Ad; arm = V[:, 0] > .26
    lab[near > .022] = 0
    lab[arm & (s > .515)] = 0  # 손목부터는 힘줄
    lab[(V[:, 1] > 1.70)] = 0; lab[V[:, 1] < .20] = 0
    N = NAMES.index
    back = (V[:, 2] < -.03) & ~arm
    lab[back & (V[:, 1] < 1.30) & (V[:, 1] > 1.0) & (V[:, 0] < .058-.1*np.clip(V[:, 1]-1.18, 0, 1)) & (near < .03)] = N('lowback')  # 허리 양옆의 세로 기둥
    neck = (V[:, 1] > 1.595) & (V[:, 1] < 1.70) & (V[:, 0] < .09)
    lab[neck & (V[:, 2] < -.02) & (V[:, 1] < 1.70-.5*np.clip(V[:, 2]+.05, 0, 1))] = N('neckBack'); lab[neck & (V[:, 2] >= .0) & (V[:, 1] < 1.64)] = N('neckFront')
    lab[(lab == N('neckBack')) & (V[:, 1] > 1.655) & (V[:, 2] > -.055)] = 0  # 턱선에는 칠하지 않음
    # 이웃 다수결로 얼룩 제거
    T = meshes[0][1]; E = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); E = np.vstack([E, E[:, ::-1]])
    for _ in range(4):
        c = np.zeros((len(V), len(NAMES)), np.int16); np.add.at(c, (E[:, 0], lab[E[:, 1]]), 1); c[np.arange(len(V)), lab] += 1; lab = c.argmax(1)
    out.append(lab)
    # 반바지는 아래에 있는 근육을 그대로 비침
    from scipy.spatial import cKDTree
    X = meshes[1][0].copy(); X[:, 0] = np.abs(X[:, 0]); D = np.full((len(NAMES), len(X)), 9.)
    for i, name, C in rec.items:
        if i: D[i] = np.minimum(D[i], dist(C, X))
    l = np.where(D.min(0) < .075, D.argmin(0), 0)
    l[~np.isin(l, [NAMES.index(n) for n in ('glutes', 'gluteMed', 'quads', 'hams', 'adductors')])] = 0  # 허리밴드에는 배·허리 근육을 칠하지 않음
    l[X[:, 1] > 1.045] = 0; out.append(l)
    np.concatenate(out).astype(np.uint8).tofile(OUT)
    for k, l in zip(('몸', '반바지'), out): print(k, len(l), {NAMES[i] or '-': int(n) for i, n in enumerate(np.bincount(l, minlength=len(NAMES))) if n})
if __name__ == '__main__': main()
