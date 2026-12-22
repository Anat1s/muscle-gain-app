"""팔을 들거나 뻗은 자세에서 어깨·겨드랑이·광배 살이 자연스럽게 이어지는 모양을 계산
keys.json = 앱에서 뽑은 기준 자세의 뼈 행렬 (keys.cjs). 자세마다 살을 탄력 있는 껍질로 보고(ARAP) 풀어,
원래 자세 기준의 차이값으로 바꿔 저장 → 앱에서 팔 방향에 따라 섞음"""
import os
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import numpy as np, json, multiprocessing as mp
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import splu
BULGE=[((.085,1.555,-.035),(.055,.05,.05),(.0,.034,.004)),((.075,1.53,.015),(.05,.035,.03),(.0,.020,.004)),((.10,1.385,.11),(.07,.05,.06),(.0,.010,-.011))]
WIDTH=.75; ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=1),1e-12)[:,None]
def vnormal(V,T):
    f=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); n=np.zeros_like(V)
    for k in range(3): np.add.at(n,T[:,k],f)
    return unit(n)
def polar(A):
    U_,_,Vt=np.linalg.svd(A); d=np.sign(np.linalg.det(U_@Vt)); U_=U_.copy(); U_[:,:,2]*=d[:,None]; return U_@Vt
def _run(key): return _one(key)
def solve_fix(VF,TF,R,names,N,u,P,S,top4):
    K=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'keys.json'))); I,w=top4(R); w=w/255.
    d=np.linalg.norm((P-(S+np.array([-.045,-.05,-.01])))/np.array([1.,1.35,1.]),axis=1); s=P[:,0]
    free=1-ss(.10,.235,d); free=free*ss(.012,.06,s); act=np.where(free>1e-3)[0]; loc=-np.ones(len(VF),int); loc[act]=np.arange(len(act))
    T=TF[(loc[TF]>=0).all(1)]; T=loc[T]; V=VF[act]; n=len(V); fr=free[act]; print('보정 정점',n)
    # 코탄젠트 가중치
    ii,jj,cc=[],[],[]
    for a,b,c in ((0,1,2),(1,2,0),(2,0,1)):
        x,y=V[T[:,a]]-V[T[:,c]],V[T[:,b]]-V[T[:,c]]; ct=np.clip((x*y).sum(1)/np.maximum(np.linalg.norm(np.cross(x,y),axis=1),1e-12),.05,5)/2
        ii+=[T[:,a],T[:,b]]; jj+=[T[:,b],T[:,a]]; cc+=[ct,ct]
    E=coo_matrix((np.concatenate(cc),(np.concatenate(ii),np.concatenate(jj))),shape=(n,n)).tocsr(); L=(diags(np.asarray(E.sum(1)).ravel())-E).tocsc(); E=E.tocoo(); ei,ej,ew=E.row,E.col,E.data
    ev=V[ei]-V[ej]; deg=np.maximum(np.asarray(L.diagonal()),1e-9)
    # 뼈를 따라가려는 힘: 가장자리는 단단히, 어깨 둘레는 아주 약하게
    pin=(1-fr)**2*30+K.get('hold',.004); lu=splu((L+diags(pin*deg)).tocsc())
    nb=diags(1/np.maximum(np.asarray((E.tocsr()>0).sum(1)).ravel(),1))@(E.tocsr()>0).astype(float)
    n0=vnormal(VF,TF); used=np.zeros(len(VF),bool); used[act]=True; out=np.where(used[u])[0]; at=[]; shapes=[]; rows=[]
    side=VF[:,0]>=0
    def one(key):
        ML=np.array(key['M']).reshape(-1,4,4).transpose(0,2,1); idx={nm:i for i,nm in enumerate(key['names'])}; X=np.diag([-1.,1,1,1]); MM=np.tile(np.eye(4),(len(names),1,1))
        for i,nm in enumerate(names):
            if nm[:-1]+'L' in idx and nm[-1] in 'LR' and nm not in ('hips','spine','chest','neck','head'): m=ML[idx[nm[:-1]+'L']]; MM[i]=m if nm[-1]=='L' else X@m@X
        B=(MM[I]*w[...,None,None]).sum(1); p0=np.einsum('nij,nj->ni',B[:,:3,:3],VF)+B[:,:3,3]; q0=p0[act]; A3=B[act][:,:3,:3]; q=q0.copy(); Rt=polar(A3)
        for it in range(40):
            if it:
                e=q[ei]-q[ej]; C=np.zeros((n,9)); o=(ew[:,None,None]*e[:,:,None]*ev[:,None,:]).reshape(-1,9)
                C=np.stack([np.bincount(ei,o[:,k],n) for k in range(9)],1).reshape(-1,3,3); sc=np.linalg.norm(C,axis=(1,2))[:,None,None]
                Rt=polar(C/np.maximum(sc,1e-15)+.9*Rt+0)
            for _ in range(6): Rt=polar((nb@Rt.reshape(-1,9)).reshape(-1,3,3)*.7+.3*Rt)   # 이웃과 비슷하게 돌도록 (주름 대신 완만하게)
            r=np.einsum('nij,nj->ni',(Rt[ei]+Rt[ej])/2,ev)*ew[:,None]; b=np.stack([np.bincount(ei,r[:,k],n) for k in range(3)],1)+(pin*deg)[:,None]*q0
            q=np.stack([lu.solve(b[:,k]) for k in range(3)],1)
        # 팔을 들 때 근육이 하는 일: 승모근은 목 옆으로 뭉쳐 오르고, 가슴은 늘어나 납작해짐 (중심, 크기, 이동 — m)
        el=ss(-.15,.85,key['dir'][1]); Pa=P[act]; sx=np.sign(VF[act][:,0])
        for c,rad,mv in BULGE:
            g=np.exp(-(((Pa-np.array(c))/np.array(rad))**2).sum(1))*np.minimum(fr*3,1)*el; q=q+g[:,None]*np.stack([mv[0]*sx,np.full(n,mv[1]),np.full(n,mv[2])],1)
        p=p0.copy(); p[act]=q; U_,sv,Vt=np.linalg.svd(B[:,:3,:3]); inv=np.einsum('nji,nj,nkj->nik',Vt,1/np.maximum(sv,.25),U_)
        dp=np.einsum('nij,nj->ni',inv,p-p0); dp[~used]=0
        # 법선: 원래 면 방향 -> 보정된 면 방향으로 돌린 뒤 뼈 회전을 되돌림
        n1=vnormal(p,TF); Rb=polar(B[:,:3,:3]); a=np.einsum('nij,nj->ni',Rb,n0); v=np.cross(a,n1); c=(a*n1).sum(1); vx=np.zeros((len(a),3,3)); vx[:,0,1],vx[:,0,2],vx[:,1,0],vx[:,1,2],vx[:,2,0],vx[:,2,1]=-v[:,2],v[:,1],v[:,2],-v[:,0],-v[:,1],v[:,0]
        G=np.eye(3)+vx+vx@vx/np.maximum(1+c,.05)[:,None,None]; Nn=np.einsum('nij,njk,nk->ni',G[u],Rb[u],unit(N)); Nr=unit(np.einsum('nji,nj->ni',B[u][:,:3,:3],Nn)); 
        dn=(Nr-unit(N))*np.clip(free[u]*6,0,1)[:,None]; dp=dp[u]
        return dp[out],dn[out],round(np.linalg.norm(q-q0,axis=1).max()*100,1)
    global _one; _one=one   # 자세마다 다른 프로세스에서 동시에 풀기
    with mp.get_context('fork').Pool(min(4,os.cpu_count())) as pool: got=pool.map(_run,K['poses'],1)
    for key,(a,b,mv) in zip(K['poses'],got): shapes.append((a,b)); rows.append(key['dir']); print(key['name'],'최대 이동',mv,'cm')
    sd=side[u][out]; res=[]
    for m in (sd,~sd): res+=[(a*m[:,None],b*m[:,None]) for a,b in shapes]
    dirs=[list(x) for x in K['zero']]+rows; D=np.array(dirs); D/=np.linalg.norm(D,axis=1)[:,None]; ph=np.exp(-(np.arccos(np.clip(D@D.T,-1,1))/WIDTH)**2)
    return dict(at=out,shapes=res,dirs=D.round(4).tolist(),solve=np.linalg.inv(ph+np.eye(len(D))*1e-3).round(4).tolist(),width=WIDTH,keys=[0]*len(K['zero'])+[1]*len(rows),count=len(rows))
