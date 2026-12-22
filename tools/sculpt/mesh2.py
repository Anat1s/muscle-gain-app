"""SDF -> 폴리곤 메시: 표면 추출, 반바지 주름, 간소화, 법선·음영(AO) 굽기"""
import numpy as np, math, sys, time
from skimage.measure import marching_cubes
from numba import njit, prange
from sdf import samp, grad
import shorts
WHAT=sys.argv[1]  # body | shorts (따로 실행해서 동시에 돌릴 수 있음)
t0=time.time(); q=np.load('o.npy'); o=q[:3].copy(); h=float(q[3]); F=np.load('F.npy'); S=np.load('S.npy')
def full(G):
    g=int(round(-o[0]/h)); A=G[g:]; return np.concatenate([A[:0:-1], A], 0), np.array([-(A.shape[0]-1)*h, o[1], o[2]])
def mc(G):
    A,oo=full(G); v,f,_,_=marching_cubes(A, 0., spacing=(h,h,h)); v=v+oo
    a,b,c=v[f[:,0]],v[f[:,1]],v[f[:,2]]; vol=np.einsum('ij,ij->i',a,np.cross(b,c)).sum()/6
    return v.astype(np.float64), (f if vol>0 else f[:,::-1])
def biggest(v,f):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    n,l=connected_components(coo_matrix((np.ones(len(f)*2),(np.r_[f[:,0],f[:,1]],np.r_[f[:,1],f[:,2]])),shape=(len(v),len(v))),directed=False)
    c=np.bincount(l); k=l==c.argmax(); m=-np.ones(len(v),int); m[k]=np.arange(k.sum()); return v[k], m[f[k[f[:,0]]]]
def vnorm(v,f):
    n=np.zeros_like(v); fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
    for i in range(3): np.add.at(n,f[:,i],fn)
    return n/(np.linalg.norm(n,axis=1)[:,None]+1e-20)
def decimate(v,f,target):
    import bpy
    me=bpy.data.meshes.new('m'); me.from_pydata(v.tolist(),[],f.tolist()); ob=bpy.data.objects.new('m',me); bpy.context.scene.collection.objects.link(ob)
    md=ob.modifiers.new('d','DECIMATE'); md.ratio=min(1,target*2/len(f)); md.use_symmetry=True; md.symmetry_axis='X'; md.use_collapse_triangulate=True
    dg=bpy.context.evaluated_depsgraph_get(); m2=ob.evaluated_get(dg).to_mesh(); m2.calc_loop_triangles()
    V=np.empty(len(m2.vertices)*3); m2.vertices.foreach_get('co',V); T=np.empty(len(m2.loop_triangles)*3,int); m2.loop_triangles.foreach_get('vertices',T)
    bpy.data.objects.remove(ob); return V.reshape(-1,3), T.reshape(-1,3)
def remesh(v,f,L,fine=None,Lf=None,pre=None,it=6):
    """균일한 삼각형으로 다시 짜기. fine=(정점→참/거짓) 부분은 Lf 길이로 촘촘하게"""
    import pymeshlab as ml  # bpy와 같은 프로세스에서 쓰면 충돌
    ms=ml.MeshSet(); ms.add_mesh(ml.Mesh(v,f))
    if pre: ms.meshing_decimation_quadric_edge_collapse(targetfacenum=pre,preservenormal=True,optimalplacement=True)
    go=lambda l,sel:ms.meshing_isotropic_explicit_remeshing(iterations=it,targetlen=ml.PureValue(l),featuredeg=60,checksurfdist=False,selectedonly=sel)
    if fine:
        go(Lf,False); m=ms.current_mesh(); V,T=m.vertex_matrix(),m.face_matrix(); sel=~fine(V)[T].any(1)
        m=ml.Mesh(V,T,f_scalar_array=sel.astype(float)); ms=ml.MeshSet(); ms.add_mesh(m); ms.compute_selection_by_condition_per_face(condselect='fq > 0.5')
        go(L,True)
    else: go(L,False)
    ms.meshing_remove_unreferenced_vertices(); m=ms.current_mesh(); return m.vertex_matrix().copy(),m.face_matrix().astype(int)
@njit(parallel=True)
def ao(G,o,h,V,N,reach,n):
    out=np.ones(len(V))
    for i in prange(len(V)):
        a=0.;w=1.;W=0.
        for s in range(1,n+1):
            e=reach*s/n; d=samp(G,o,h,V[i,0]+N[i,0]*e,V[i,1]+N[i,1]*e,V[i,2]+N[i,2]*e); a+=w*max(0.,e-d)/e; W+=w; w*=.82
        out[i]=1-a/W
    return out
@njit(parallel=True)
def fgrad(G,o,h,V,e):
    N=np.zeros_like(V)
    for i in prange(len(V)): N[i]=grad(G,o,h,V[i,0],V[i,1],V[i,2],e)
    for i in prange(len(V)):
        if V[i,0]<0: N[i,0]=N[i,0]
    return N
from scipy.spatial import cKDTree
if WHAT=='body':
    # ---------- 몸 ----------
    v,f=biggest(*mc(F)); print('body raw',len(v),time.time()-t0)
    y=v[:,1]; tor=np.abs(v[:,0])<.30; d=np.array([samp(S,o,h,*p) for p in v[(y>.70)&(y<1.09)&tor]]); hid=np.zeros(len(v),bool); hid[np.where((y>.70)&(y<1.09)&tor)[0]]=d<-.004
    hid&=(y>shorts.HEM+.11)&(y<shorts.TOP-.022)
    fine=lambda P:(np.abs(P[:,0])>.565)|(P[:,1]<.115)
    V,T=remesh(v,f,.0076,fine,.0040,pre=420000); print('remesh',len(V),round(time.time()-t0,1))
    for _ in range(4):  # 조각 원본 표면에 붙이기
        d=np.array([samp(F,o,h,*p) for p in V]); g=fgrad(F,o,h,V,h); V=V-g*np.clip(d,-.004,.004)[:,None]
    VF,TF=V.copy(),T.copy()
    # 표면에 다시 붙이고 법선은 조각 원본에서
    N=np.where(fine(V)[:,None],fgrad(F,o,h,V,1.2*h),fgrad(F,o,h,V,1.9*h)); N/=np.linalg.norm(N,axis=1)[:,None]
    from scipy.spatial import cKDTree
    kt=cKDTree(v); hidV=hid[kt.query(V)[1]]
    keep=~hidV[T].all(1); T=T[keep]; u=np.unique(T); m=-np.ones(len(V),int); m[u]=np.arange(len(u)); V,N,T=V[u],N[u],m[T]
    A=np.minimum(ao(F,o,h,V,N,.030,6), 1); print('body final',len(V),len(T))
    B=np.minimum(S,F); A2=ao(B,o,h,V,N,.045,7)  # 반바지 밑 그늘 포함
    A=np.minimum(A,np.where((V[:,1]>.5)&(V[:,1]<1.16)&(np.abs(V[:,0])<.3),A2+.03,1))
    np.savez('mesh_body.npz',VF=VF,TF=TF,u=u,V=V,N=N,T=T,A=A); print('body',round(time.time()-t0,1))
else:
    # ---------- 반바지 ----------
    sv,sf=biggest(*mc(S)); print('shorts raw',len(sv))
    rng=np.random.default_rng(7); x,y,z=sv.T; TOP,HEM=shorts.TOP,shorts.HEM
    a=np.arctan2(x,z); side=np.where(x>=0,1.,-1.)
    leg,y0,dy=shorts.tabl([[.98,.090,0,0,0],[.90,.104,0,0,0],[.85,.109,0,0,0],[.78,.1155,0,0,0],[.72,.1240,0,0,0],[.60,.1320,0,0,0]]); c=np.interp(y,y0+dy*np.arange(len(leg)),leg[:,0])
    phi=np.arctan2(np.abs(x)-c,z+.004); lw=np.clip((.92-y)/.10,0,1); lw=lw*lw*(3-2*lw)
    wrap=lambda t:(t+np.pi)%(2*np.pi)-np.pi
    sst=lambda e0,e1,t:(lambda k:k*k*(3-2*k))(np.clip((t-e0)/(e1-e0),0,1))
    disp=np.zeros(len(sv)); band=1.032
    yb=(TOP-y)/(TOP-band); inb=sst(-.02,.06,yb)*sst(1.05,.97,yb)
    disp+=inb*(.0042*np.abs(np.sin(np.pi*3*np.clip(yb,0,1)))**.7-.0008+.0007*np.sin(a*84+3*np.sin(a*5))*(.6+.4*np.sin(a*13)))
    disp-=.0030*np.exp(-((y-band+.002)/.006)**2)
    under=y<band+.002
    for i in range(46):   # 허리 밴드 아래 잔주름
        a0=-np.pi+2*np.pi*(i+rng.uniform(-.3,.3))/46; w=rng.uniform(.030,.060); L=rng.uniform(.025,.085)*(1.25 if abs(a0)<1.1 else .9); am=rng.uniform(.0022,.0050); dr=rng.uniform(-.6,.6)
        dist=wrap(a-a0-dr*(band-y)); disp+=np.where(under,am*np.exp(-(dist/(w*(1+3.0*(band-y).clip(0)/.1)))**2)*np.exp(-((band-y).clip(0)/L)**1.6)*sst(0,.010,band-y),0)
    for s in (1,-1):      # 다리통 세로 주름
        for a0,w,am,yt,dr in [(-.35,.16,.0042,.90,.5),(.25,.20,.0036,.93,-.3),(.85,.18,.0045,.90,.4),(1.45,.22,.0030,.86,-.2),(2.15,.20,.0045,.89,.5),(2.75,.18,.0038,.87,-.4),(-2.75,.20,.0040,.86,.3),(-1.0,.18,.0025,.80,.2)]:
            a1=a0+rng.uniform(-.12,.12); dist=wrap(phi-a1-dr*(yt-y)-.10*np.sin(18*y+a0*5)); disp+=np.where(side==s,am*rng.uniform(.8,1.2)*np.exp(-(dist/w)**2)*sst(yt+.03,yt-.08,y),0)
    def crease(p0,p1,w,am,front):  # 비스듬한 당김 주름
        global disp
        P=np.stack([np.abs(x),y],1); d=np.array(p1)-p0; t=np.clip(((P-p0)@d)/(d@d),0,1); q=P-(np.array(p0)+t[:,None]*d); g=np.exp(-(q**2).sum(1)/w**2)*np.sin(np.pi*np.clip(t*.9+.08,0,1))
        disp+=am*g*(sst(-.01,.04,z) if front else sst(.01,-.04,z))
    for k,(p0,p1,w,am) in enumerate([((.020,.815),(.150,.905),.011,.0040),((.018,.835),(.120,.965),.010,.0034),((.022,.795),(.170,.835),.011,.0036),((.030,.775),(.175,.775),.012,.0026)]): crease(np.array(p0),np.array(p1),w,am,True)
    for p0,p1,w,am in [((.020,.820),(.150,.860),.012,.0040),((.024,.800),(.170,.815),.011,.0034),((.018,.850),(.130,.930),.013,.0028)]: crease(np.array(p0),np.array(p1),w,am,False)
    seam=(np.exp(-(x/.0032)**2)*sst(.80,.83,y)*sst(1.035,1.02,y)); disp-=.0016*seam
    hemy=HEM+.006*np.clip((np.abs(x)-.03)/.2,0,1)**2; disp-=.0011*np.exp(-((y-hemy-.014)/.0022)**2); disp+=.0008*sst(.014,.010,y-hemy)
    R=np.stack([np.where(lw>0,(1-lw)*np.sin(a)+lw*np.sin(phi)*side,np.sin(a)),0*x,(1-lw)*np.cos(a)+lw*np.cos(phi)],1); R/=np.linalg.norm(R,axis=1)[:,None]+1e-9
    sv2=sv+R*disp[:,None]
    from scipy.sparse import coo_matrix, diags
    e=np.vstack([sf[:,[0,1]],sf[:,[1,2]],sf[:,[2,0]]]); e=np.vstack([e,e[:,::-1]]); L=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(sv2),)*2).tocsr(); L.data[:]=1; L=diags(1/np.asarray(L.sum(1)).ravel())@L
    for _ in range(5):  # 격자 계단 자국 없애기 (부피는 유지)
        sv2=sv2+.5*(L@sv2-sv2); sv2=sv2-.53*(L@sv2-sv2)
    sn=vnorm(sv2,sf)
    for _ in range(5): sn=.4*sn+.6*(L@sn)
    sn/=np.linalg.norm(sn,axis=1)[:,None]
    SV,ST=decimate(sv2,sf,16000); near=cKDTree(sv2).query(SV,k=6); w=1/(near[0]+1e-5); SN=(sn[near[1]]*w[...,None]).sum(1); SN/=np.linalg.norm(SN,axis=1)[:,None]
    # 주름 골짜기 음영: 변위의 국소 오목함 + 몸/반바지 SDF
    from scipy.ndimage import gaussian_filter
    B=np.minimum(S,F); SA=ao(B,o,h,SV-0*SN,SN,.030,6); bl=cKDTree(sv2); idx=bl.query(SV)[1]; ii=bl.query(SV,k=60)[1]; cur=disp[idx]-disp[ii].mean(1); SA=np.clip(SA+np.clip(cur*110,-.45,.10),.15,1)
    print('shorts final',len(SV),len(ST),time.time()-t0)
    np.savez('mesh_shorts.npz',SV=SV,SN=SN,ST=ST,SA=SA)
