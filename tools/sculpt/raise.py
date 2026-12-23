"""팔을 머리 위로 든 자세의 어깨 모양 다듬기 (rig.py 다음 단계, GLB 안의 보정값만 고침)
목과 어깨 사이의 움푹한 골을 승모근으로 채우고, 항아리 테두리처럼 솟은 윗가슴을 눕힘
실행: python raise.py 원본.glb 결과.glb"""
import sys, os, json, struct
import numpy as np
from scipy.sparse import coo_matrix, diags

# 자세별 세기. 밀어낼 곳: (중심 x, y, z), (퍼지는 크기), (이동) — 팔을 든 자세의 가슴 기준 좌표, m
POWER = {'up': 1.0, 'upOut': .6, 'upBack': .6}
AREAS = [
    ((.116, 1.615, -.015), (.036, .055, .060), (0, .044, 0)),         # 승모근이 목 옆에서 어깨까지 비탈지게 이어짐
    ((.125, 1.660, -.005), (.028, .036, .050), (.012, .004, 0)),      # 안쪽으로 뭉친 어깨를 팔 쪽으로
    ((.115, 1.575, .065), (.045, .050, .045), (.004, .030, -.004)),   # 쇄골 위 앞쪽 골
    ((.190, 1.560, .085), (.055, .060, .055), (-.004, .020, -.022)),  # 솟은 윗가슴 모서리를 눕힘
]
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)

def main(src, dst):
    raw = open(src, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]
    J = json.loads(raw[20:20 + n]); start = 28 + n; data = bytearray(raw)
    def view(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); c = NC[a['type']]
        st = v.get('byteStride', dt.itemsize * c)
        return np.ndarray((a['count'], c), dt, data, start + v.get('byteOffset', 0) + a.get('byteOffset', 0), (st, dt.itemsize))
    prim = J['meshes'][0]['primitives'][0]; A = prim['attributes']; fix = J['meshes'][0]['extras']['fix']
    names = [x['name'] for x in J['nodes']][:len(J['skins'][0]['joints'])]
    Qp = view(A['POSITION'])[:, :3] / 32767.; N0 = unit(view(A['NORMAL'])[:, :3] / 127.)
    I = view(A['JOINTS_0']); W = view(A['WEIGHTS_0']) / 255.; T = view(prim['indices']).reshape(-1, 3).astype(int)
    # Q(정규화 → bind 좌표) = 가슴 bind @ 가슴 역행렬
    ci = names.index('chest'); bind = np.array(J['nodes'][ci]['matrix']).reshape(4, 4).T
    Q = bind @ view(J['skins'][0]['inverseBindMatrices']).astype(float)[ci].reshape(4, 4).T
    sc = Q[0, 0]; V = Qp * sc + Q[:3, 3]; at = view(fix['index']).ravel().astype(int); cnt = fix['count']
    # 이음매에서 갈라진 정점을 하나로
    _, first, inv = np.unique(np.round(V, 5), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); m = len(first)
    TW = inv[T]; e = np.vstack([TW[:, [0, 1]], TW[:, [1, 2]], TW[:, [2, 0]]]); e = np.vstack([e, e[:, ::-1]])
    E = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(m, m)).tocsr(); E.data[:] = 1; E.setdiag(0); E.eliminate_zeros()
    S = diags(1 / np.maximum(np.asarray(E.sum(1)).ravel(), 1)) @ E
    can = np.zeros(m); can[inv[at]] = 1
    K = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'keys.json')))
    def normals(p):
        f = np.cross(p[TW[:, 1]] - p[TW[:, 0]], p[TW[:, 2]] - p[TW[:, 0]]); o = np.zeros_like(p)
        for k in range(3): np.add.at(o, TW[:, k], f)
        return unit(o)
    X = np.diag([-1., 1, 1, 1])
    for ki, key in enumerate(K['poses']):
        pw = POWER.get(key['name'])
        if not pw: continue
        ML = np.array(key['M']).reshape(-1, 4, 4).transpose(0, 2, 1); MM = np.tile(np.eye(4), (len(names), 1, 1))
        for nm, M in zip(key['names'], ML):
            MM[names.index(nm)] = M; MM[names.index(nm[:-1] + 'R')] = X @ M @ X
        B = (MM[I] * W[..., None, None]).sum(1); Bi = np.linalg.inv(B[:, :3, :3])
        dp = np.zeros_like(V)
        P = [view(fix['position'][ki + side * cnt]) for side in (0, 1)]; Nn = [view(fix['normal'][ki + side * cnt]) for side in (0, 1)]
        for q in P: dp[at] += q[:, :3] / 32767. * sc
        p0 = np.einsum('nij,nj->ni', B[:, :3, :3], V + dp) + B[:, :3, 3]
        w0 = p0[first].copy(); w1 = w0.copy(); w1[:] = np.stack([np.bincount(inv, p0[:, k], m) for k in range(3)], 1) / np.bincount(inv)[:, None]; w0 = w1.copy(); n0 = normals(w0)
        # 보정 범위의 가장자리에서는 0 이 되게
        fade = can.copy()
        for _ in range(12): fade = np.minimum(can, S @ fade)
        side = np.sign(V[first, 0]); a = np.abs(w0[:, 0])
        for c, r, mvv in AREAS:
            g = np.exp(-(((np.stack([a, w0[:, 1], w0[:, 2]], 1) - c) / np.array(r)) ** 2).sum(1)) * fade * pw
            w1 += g[:, None] * np.stack([side * mvv[0], np.full(m, mvv[1]), np.full(m, mvv[2])], 1)
        mv = w1 - w0; n1 = normals(w1); print(key['name'], '최대 이동 %.1fcm' % (np.linalg.norm(mv, axis=1).max() * 100), '정점', int((np.linalg.norm(mv, axis=1) > 5e-4).sum()))
        # bind 좌표의 차이값으로 되돌려 저장. 법선은 바뀐 만큼만 더함
        ddp = np.einsum('nij,nj->ni', Bi, mv[inv]); 
        dn = np.einsum('nji,nj->ni', B[:, :3, :3], (n1 - n0)[inv])
        for side, sg in ((0, 1), (1, -1)):
            on = (V[at, 0] >= 0) if side == 0 else (V[at, 0] < 0)
            P[side][:, :3] = np.where(on[:, None], np.round(np.clip(P[side][:, :3] / 32767. + ddp[at] / sc, -1, 1) * 32767), P[side][:, :3])
            Nn[side][:, :3] = np.where(on[:, None], np.round(np.clip(Nn[side][:, :3] / 127. * 2 + dn[at], -2, 2) / 2 * 127), Nn[side][:, :3])
    open(dst, 'wb').write(bytes(data))

main(sys.argv[1], sys.argv[2])
