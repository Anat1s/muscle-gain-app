"""마른 몸 모양: 완성된 mannequin.glb에서 근육을 덜어 낸 모양을 계산해 models/slim.bin 으로 저장
(정점마다 원래 모양과의 차이. 몸 정점 다음에 반바지 정점: 위치 int16×3 전부 → 법선 int8×3 전부)
앱의 '몸 성장' 화면에서 0(지금 모델) ~ 1(마른 몸) 사이로 섞어 씀
실행: python tools/sculpt/slim.py [mannequin.glb]   (numpy, scipy 필요. mannequin.glb·muscles.bin 을 바꾸면 다시 실행)"""
import json, os, struct, sys
import numpy as np
from scipy.sparse import coo_matrix, diags

HERE = os.path.dirname(os.path.abspath(__file__))
GLB = sys.argv[1] if len(sys.argv) > 1 else HERE + '/../../models/mannequin.glb'
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
curve = lambda x, pts: np.interp(x, [p[0] for p in pts], [p[1] for p in pts])

# 굵기 비율 (1 = 그대로). 관절은 뼈라서 거의 안 줄고, 근육 한가운데가 많이 줄어듦. (위치 0=시작 관절 ~ 1=끝 관절, 비율)
LIMB = {
    'ua': [(-.3, .84), (0, .80), (.25, .72), (.55, .70), (.8, .78), (1, .90), (1.2, .92)],
    'fa': [(-.2, .90), (0, .88), (.25, .77), (.5, .80), (.8, .90), (1, .96), (1.2, 1)],
    'th': [(-.3, .92), (0, .88), (.2, .82), (.5, .79), (.8, .85), (1, .93), (1.2, .94)],
    'sh': [(-.2, .94), (0, .92), (.25, .79), (.5, .82), (.8, .94), (1, 1), (1.2, 1)],
}
# 몸통: 높이(m)마다 좌우 / 앞 / 뒤 비율
WIDE = [(.85, .95), (.97, .95), (1.08, .99), (1.18, .97), (1.28, .91), (1.38, .86), (1.46, .88), (1.54, .92), (1.60, .90)]
FRONT = [(.85, .95), (1.0, .97), (1.12, .95), (1.25, .88), (1.36, .78), (1.44, .80), (1.52, .92), (1.60, .92)]
GAIN = 1.45  # 위 비율을 얼마나 세게 적용할지
BACK = [(.85, .84), (.95, .82), (1.08, .93), (1.2, .90), (1.35, .86), (1.45, .84), (1.54, .86), (1.60, .88)]

def main():
    raw = open(GLB, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; J = json.loads(raw[20:20 + n]); B = raw[28 + n:]
    def view(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); c = NC[a['type']]
        st = v.get('byteStride', dt.itemsize * c) // dt.itemsize
        return np.frombuffer(B, dt, a['count'] * st, v.get('byteOffset', 0)).reshape(-1, st)[:, :c]
    names = [J['nodes'][j]['name'] for j in J['skins'][0]['joints']]
    bind = np.array([np.array(J['nodes'][j]['matrix']).reshape(4, 4).T for j in J['skins'][0]['joints']])
    at = {k: M[:3, 3] for k, M in zip(names, bind)}
    Q = bind[0] @ view(J['skins'][0]['inverseBindMatrices']).astype(float)[0].reshape(4, 4).T
    sc = Q[0, 0]
    ids = np.frombuffer(open(os.path.join(os.path.dirname(GLB), 'muscles.bin'), 'rb').read(), np.uint8)
    # 뼈 이름 → 어느 부위의 규칙을 따르는지
    seg = {}
    for s in 'LR':
        seg.update({f'ua{s}': (at['ua' + s], at['faA' + s], LIMB['ua']), f'fa{s}': (at['faA' + s], at['hand' + s], LIMB['fa']),
                    f'th{s}': (at['th' + s], at['sh' + s], LIMB['th']), f'sh{s}': (at['sh' + s], at['ft' + s], LIMB['sh'])})
    def rule(nm):
        s = nm[-1]; b = nm[:-1]
        if nm in ('hips', 'spine', 'chest'): return ['torso']
        if nm == 'neck': return ['neck']
        return {'clav': ['torso'], 'shH': ['torso', 'ua' + s], 'uaS': ['ua' + s], 'ua': ['ua' + s], 'elH': ['ua' + s, 'fa' + s], 'faA': ['fa' + s], 'faB': ['fa' + s], 'faC': ['fa' + s],
                'hipH': ['torso', 'th' + s], 'th': ['th' + s], 'knH': ['th' + s, 'sh' + s], 'sh': ['sh' + s]}.get(b, [])
    keys = ['torso', 'neck'] + list(seg)
    R = np.zeros((len(names), len(keys)))
    for i, nm in enumerate(names):
        for k in rule(nm): R[i, keys.index(k)] = 1 / len(rule(nm))

    out_p, out_n, off, zc = [], [], 0, None
    for mesh in J['meshes']:
        prim = mesh['primitives'][0]; A = prim['attributes']
        V = view(A['POSITION'])[:, :3] / 32767. * sc + Q[:3, 3]; N0 = unit(view(A['NORMAL'])[:, :3] / 127.)
        T = view(prim['indices']).reshape(-1, 3).astype(int)
        W = view(A['WEIGHTS_0']) / 255.; W = W / W.sum(1, keepdims=True)
        G = (R[view(A['JOINTS_0'])] * W[..., None]).sum(1)  # 정점마다 부위별 비중
        mid = ids[off:off + len(V)]; off += len(V)
        if zc is None:  # 높이마다 몸통 앞뒤의 가운데 (반바지 밑은 몸이 비어 있어서 아래쪽은 허리 값을 이어 씀)
            zc = []
            for h in np.arange(.85, 1.6, .03):
                z = V[(G[:, 0] > .8) & (abs(V[:, 1] - h) < .03) & (abs(V[:, 0]) < .08), 2]
                if len(z) > 20: zc.append((h, (z.min() + z.max()) / 2))
            print('몸통 가운데', [(round(a, 2), round(b, 3)) for a, b in zc[::4]])
        D = np.zeros_like(V); y = V[:, 1]
        q = V.copy(); q[:, 2] -= curve(y, zc)
        t = np.stack([q[:, 0] * (curve(y, WIDE) - 1), np.zeros(len(V)), q[:, 2] * (np.where(q[:, 2] > 0, curve(y, FRONT), curve(y, BACK)) - 1)], 1)
        t[:, 1] -= .016 * (mid == 1) * np.clip((y - 1.50) / .05, 0, 1)  # 솟은 승모근은 낮게
        D += G[:, :1] * t
        nk = V - at['neck']; ax = unit(at['head'] - at['neck']); r = nk - (nk @ ax)[:, None] * ax; r[:, 2] -= .0
        D += G[:, 1:2] * r * (curve(y, [(1.54, .86), (1.6, .84), (1.66, .92), (1.70, 1)]) - 1)[:, None]
        for i, k in enumerate(list(seg)):
            a, b, pts = seg[k]; L = np.linalg.norm(b - a); ax = (b - a) / L; q = V - a; u = q @ ax
            r = q - np.maximum(u, 0)[:, None] * ax  # 시작 관절보다 바깥(어깨 끝)은 관절 중심으로 둥글게
            D += G[:, 2 + i:3 + i] * r * (curve(u / L, pts) - 1)[:, None]
        # 이음매에서 갈라진 정점을 하나로 묶고, 이웃끼리 섞어 매끈하게
        _, first, inv = np.unique(np.round(V, 5), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); m = len(first)
        TW = inv[T]; e = np.vstack([TW[:, [0, 1]], TW[:, [1, 2]], TW[:, [2, 0]]]); e = np.vstack([e, e[:, ::-1]])
        E = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(m, m)).tocsr(); E.data[:] = 1; E.setdiag(0); E.eliminate_zeros()
        S = diags(1 / np.maximum(np.asarray(E.sum(1)).ravel(), 1)) @ E
        d = D[first] * GAIN
        for _ in range(14 if mesh['name'] == 'body' else 0): d = .5 * d + .5 * (S @ d)  # 반바지는 안감이 겉과 이어져 있어 섞으면 비어져 나옴
        p0 = V[first]; p = p0 + d
        if mesh['name'] == 'body':  # 근육 사이 골을 얕게 (손·발·머리는 그대로)
            soft = np.clip(G[first].sum(1) * 1.2 - .2, 0, 1)[:, None]
            for _ in range(6): soft = np.minimum(soft, S @ soft + .02)
            for _ in range(13): p = p + .5 * soft * (S @ p - p)
            # 반바지 안에서 잘린 가장자리는 매끈하게 펴는 계산에서 튀어나오므로, 원래 줄인 모양으로 되돌리고 조금 더 안으로
            u, c = np.unique(np.sort(e, 1), axis=0, return_counts=True); rim = np.zeros(m); rim[np.unique(u[c == 2])] = 1
            for _ in range(14): rim = np.maximum(rim, S @ rim)
            rim = np.clip(rim * 1.6, 0, 1)[:, None] * (p0[:, 1:2] < 1.2)
            axis = np.stack([np.where(p0[:, 1] < .95, np.sign(p0[:, 0]) * .118, 0), p0[:, 1], np.zeros(m)], 1)
            p = p * (1 - rim) + (axis + (p0 + d - axis) * .88) * rim
        def normals(p):
            f = np.cross(p[TW[:, 1]] - p[TW[:, 0]], p[TW[:, 2]] - p[TW[:, 0]]); o = np.zeros_like(p)
            for k in range(3): np.add.at(o, TW[:, k], f)
            return unit(o)
        dn = (normals(p) - normals(p0))[inv]; dp = (p - p0)[inv]
        print(mesh['name'], '정점', len(V), '가장 많이 들어간 곳 %.1fcm' % (np.linalg.norm(dp, axis=1).max() * 100))
        for k in ('torso', *seg):
            w = G[:, keys.index(k)] > .9
            if w.any() and k[-1] != 'R': print('  %-6s 평균 %.1fcm' % (k, np.linalg.norm(dp[w], axis=1).mean() * 100))
        out_p.append(np.clip(np.round(dp / sc * 32767), -32767, 32767).astype('<i2')); out_n.append(np.clip(np.round(dn * 127), -127, 127).astype(np.int8))
    path = os.path.join(os.path.dirname(GLB), 'slim.bin')
    open(path, 'wb').write(b''.join(x.tobytes() for x in out_p + out_n)); print(path, os.path.getsize(path))

main()
