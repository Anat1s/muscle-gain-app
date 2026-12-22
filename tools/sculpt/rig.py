"""뼈대 + 스킨 가중치 + GLB 저장"""
import numpy as np, math, json, struct, sys, bpy, time
from body import *
from mathutils import Vector
t0=time.time(); M={**np.load('mesh_body.npz'),**np.load('mesh_shorts.npz')}; VF,TF,u=M['VF'],M['TF'],M['u']
ap=lambda s,f,o:S+Ad*s+Af*f+Ao*o; mir=np.array([-1,1,1.])
EL,WR=ap(LUA,0,0),ap(LUA+LFA,0,0); KN=HJ+Ld*LTH
# ---- 열확산용 뼈 선분 (이름, 시작, 끝) ----
seg=[('hips',(0,.97,-.01),(0,1.10,-.005)),('hips',(.07,1.03,-.01),(.09,.985,-.03)),('spine',(0,1.14,0),(0,1.29,.0)),('spine',(.07,1.16,.01),(.08,1.27,.01)),
 ('chest',(0,1.32,.0),(0,1.52,-.02)),('chest',(.09,1.34,.03),(.09,1.46,.04)),('chest',(.10,1.33,-.04),(.09,1.46,-.06)),('clav',(.05,1.525,.0),(.165,1.53,-.015)),
 ('neck',(0,1.565,-.012),(0,1.645,.0)),('head',(0,1.67,.01),(0,1.83,.005)),('head',(0,1.68,.03),(0,1.66,.07)),
 ('ua',S+Ad*.015,EL-Ad*.01),('fa',EL+Ad*.01,WR-Ad*.01),('hand',WR+Ad*.005,ap(.645,0,0)),('th',HJ+Ld*.03,KN-Ld*.01),('sh',KN+Ld*.01,ANK-Ld*.012),('ft',ANK-np.array([0,.02,0]),ANK+Ff*.10-np.array([0,.055,0])),('ft',ANK-np.array([0,.045,0]),ANK-Ff*.04-np.array([0,.05,0]))]
FJ={}
for nm,sg,r in FING:
    J=finger_joints(sg); FJ[nm]=np.array([ap(*p) for p in J])
FJ['thumb']=np.array([ap(*p) for p in THUMB])
for nm,J in FJ.items():
    for i in range(3): seg.append((f'{nm}{i}',J[i]+(J[i+1]-J[i])*.05,J[i+1]-(J[i+1]-J[i])*.05))
me=bpy.data.meshes.new('b'); me.from_pydata(VF.tolist(),[],TF.tolist()); ob=bpy.data.objects.new('b',me); sc=bpy.context.scene; sc.collection.objects.link(ob)
ar=bpy.data.armatures.new('a'); ao=bpy.data.objects.new('a',ar); sc.collection.objects.link(ao); bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
for i,(n,a,b) in enumerate(seg):
    for sd,m in (('L',np.ones(3)),('R',mir)):
        a_,b_=np.array(a,float)*m,np.array(b,float)*m
        if sd=='R' and abs(a[0])<1e-9 and abs(b[0])<1e-9: continue
        e=ar.edit_bones.new(f'{i}|{n}|{sd}'); e.head=Vector(a_); e.tail=Vector(b_)
bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active=ao
r=bpy.ops.object.parent_set(type='ARMATURE_AUTO'); print('heat',r,round(time.time()-t0,1))
CEN={'hips','spine','chest','neck','head'}
base=sorted({(n if n in CEN else n+sd) for n,_,_ in seg for sd in 'LR'}); bi={n:i for i,n in enumerate(base)}
W=np.zeros((len(VF),len(base))); gm={}
for g in ob.vertex_groups:
    _,n,sd=g.name.split('|'); gm[g.index]=bi[n if n in CEN else n+sd]
for i,v in enumerate(me.vertices):
    for g in v.groups: W[i,gm[g.group]]+=g.weight
z=W.sum(1)<1e-4; print('빈 정점',z.sum())
from scipy.spatial import cKDTree
if z.any(): W[z]=W[~z][cKDTree(VF[~z]).query(VF[z])[1]]
W/=W.sum(1)[:,None]
# ---- 부드럽게 ----
from scipy.sparse import coo_matrix, diags
def lap(T,n):
    e=np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); e=np.vstack([e,e[:,::-1]]); A=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)).tocsr(); A.data[:]=1; return diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
Lp=lap(TF,len(VF)); X=np.abs(VF[:,0]); P=np.stack([X,VF[:,1],VF[:,2]],1); s=(P-S)@Ad; hand=np.clip((s-.56)/.03,0,1)*(X>.3)
for it in range(14):
    k=(.6*np.where(hand>.5,(it<2)*.6,1))[:,None]; W=W*(1-k)+k*(Lp@W)
# 어깨·겨드랑이는 더 넓게 퍼지게
dS=np.linalg.norm(P-(S+np.array([-.02,-.05,0])),axis=1); kk=(.6*np.clip((.19-dS)/.08,0,1))[:,None]
for it in range(45): W=W*(1-kk)+kk*(Lp@W)
C=lambda n,sd:W[:,bi[n+sd]]
# ---- 최종 뼈 ----
fingers=[f'{nm}{i}' for nm in FJ for i in range(3)]
SB=['clav','shH','uaS','ua','elH','faA','faB','faC','hand']+fingers+['hipH','th','knH','sh','ft']
names=['hips','spine','chest','neck','head']+[n+sd for sd in 'LR' for n in SB]; ni={n:i for i,n in enumerate(names)}
R=np.zeros((len(VF),len(names)))
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
for n in CEN: R[:,ni[n]]=W[:,bi[n]]
for sd in 'LR':
    own=(VF[:,0]>=0) if sd=='L' else (VF[:,0]<0)
    arm=C('ua',sd)+C('fa',sd)+C('hand',sd)+sum(C(f,sd) for f in fingers); tor=1-arm
    # 어깨: 몸통<->팔 전환을 두 단계로 (절반 회전 뼈)
    a1=np.clip(2*arm-1,0,1); half=1-np.abs(2*arm-1); keep=np.where(tor>1e-6,np.clip(1-2*arm,0,1)/np.maximum(tor,1e-6),0)
    isarm=arm>1e-5
    for n in CEN: R[:,ni[n]]*=np.where(isarm,keep,1)
    R[:,ni['clav'+sd]]+=C('clav',sd)*np.where(isarm,keep,1); R[:,ni['shH'+sd]]+=half
    # 팔 안쪽 분배
    ua=C('ua',sd); rest=np.maximum(arm-ua,0); e=np.where(arm>1e-6,rest/np.maximum(arm,1e-6),0)  # 0=위팔 1=아래팔쪽
    up=np.clip(1-2*e,0,1); eh=1-np.abs(2*e-1); lo=np.clip(2*e-1,0,1); tw=ss(.03,.20,s)
    R[:,ni['uaS'+sd]]+=a1*up*(1-tw); R[:,ni['ua'+sd]]+=a1*up*tw; R[:,ni['elH'+sd]]+=a1*eh
    hw=np.where(rest>1e-6,(rest-C('fa',sd))/np.maximum(rest,1e-6),0)  # 손쪽 비율
    tB=np.clip((s-.34)/.11,0,1); tC=np.clip((s-.45)/.10,0,1); fa=a1*lo*(1-hw)
    R[:,ni['faA'+sd]]+=fa*(1-tB); R[:,ni['faB'+sd]]+=fa*tB*(1-tC); R[:,ni['faC'+sd]]+=fa*tB*tC
    hs=np.maximum(rest-C('fa',sd),1e-9)
    for n in ['hand']+fingers: R[:,ni[n+sd]]+=a1*lo*hw*C(n,sd)/hs
    # 다리
    leg=C('th',sd)+C('sh',sd)+C('ft',sd); a1=np.clip(2*leg-1,0,1); half=1-np.abs(2*leg-1); isl=leg>1e-5; keep=np.where(isl,np.clip(1-2*leg,0,1)/np.maximum(1-leg,1e-6),1)
    for n in CEN: R[:,ni[n]]*=keep
    R[:,ni['hipH'+sd]]+=half; e=np.where(leg>1e-6,1-C('th',sd)/np.maximum(leg,1e-6),0)
    R[:,ni['th'+sd]]+=a1*np.clip(1-2*e,0,1); R[:,ni['knH'+sd]]+=a1*(1-np.abs(2*e-1)); lo=np.clip(2*e-1,0,1); ff=np.where(leg>1e-6,C('ft',sd)/np.maximum(C('ft',sd)+C('sh',sd),1e-6),0)
    R[:,ni['sh'+sd]]+=a1*lo*(1-ff); R[:,ni['ft'+sd]]+=a1*lo*ff
R=np.clip(R,0,None); R/=R.sum(1)[:,None]
RB=R[u]
# ---- 반바지: 몸 가중치를 옮겨와 넓게 펴기 ----
SV,ST=M['SV'],M['ST']; d,i=cKDTree(VF[np.abs(VF[:,0])<.28]).query(SV,k=8); idx=np.where(np.abs(VF[:,0])<.28)[0][i]; w=1/(d+.004)**2; RS=(R[idx]*w[...,None]).sum(1)/w.sum(1)[:,None]
Ls=lap(ST,len(SV)); fix=np.zeros(len(SV))
for it in range(60): RS=RS*.45+.55*(Ls@RS)
def top4(R):
    I=np.argsort(-R,1)[:,:4]; w=np.take_along_axis(R,I,1); w/=w.sum(1)[:,None]; q=np.floor(w*255+.5).astype(int); q[:,0]+=255-q.sum(1); I=np.where(q>0,I,0); return I.astype(np.uint8),q.astype(np.uint8)
# ---- 바인드 행렬 ----
def fr(pos,y,z):
    y=U(y); z=np.array(z,float); z=U(z-y*(z@y)); x=np.cross(y,z); m=np.eye(4); m[:3,0],m[:3,1],m[:3,2],m[:3,3]=x,y,z,pos; return m
def tr(p): m=np.eye(4); m[:3,3]=p; return m
bind={'hips':tr((0,1.016,0)),'spine':tr((0,1.136,0)),'chest':tr((0,1.356,0)),'neck':tr((0,1.556,0)),'head':tr((0,1.656,0))}
for sd,m in (('L',np.ones(3)),('R',mir)):
    q=lambda p:np.array(p)*m
    bind['clav'+sd]=tr(q((.02,1.536,.03)))
    for n in ('shH','uaS','ua'): bind[n+sd]=fr(q(S),-q(Ad),Af)
    for n in ('elH','faA','faB','faC'): bind[n+sd]=fr(q(EL),-q(Ad),Af)
    bind['hand'+sd]=fr(q(WR),-q(Ad),Af)
    for nm,J in FJ.items():
        for k in range(3): bind[f'{nm}{k}{sd}']=tr(q(J[k]))
    for n in ('hipH','th'): bind[n+sd]=fr(q(HJ),-q(Ld),Lf)
    for n in ('knH','sh'): bind[n+sd]=fr(q(KN),-q(Ld),Lf)
    a=FY if sd=='L' else -FY; f=np.eye(4); f[:3,:3]=[[math.cos(a),0,math.sin(a)],[0,1,0],[-math.sin(a),0,math.cos(a)]]; f[:3,3]=q(ANK); bind['ft'+sd]=f
# ---- GLB ----
allV=np.vstack([M['V'],SV]); c=(allV.max(0)+allV.min(0))/2; sc_=float((allV.max(0)-allV.min(0)).max()/2)*1.0001
Q=np.eye(4)*sc_; Q[3,3]=1; Q[:3,3]=c
bufs=[]; views=[]; acc=[]
def add(arr,ct,ty,norm=False,target=None,mm=None):
    b=arr.tobytes(); off=sum(len(x) for x in bufs); b+=b'\0'*(-len(b)%4); v={'buffer':0,'byteOffset':off,'byteLength':len(b)}
    if target: v['target']=target
    if target==34962 and arr.ndim==2: v['byteStride']=arr.strides[0]
    bufs.append(b); views.append(v); a={'bufferView':len(views)-1,'componentType':ct,'count':len(arr) if arr.ndim>1 else arr.size,'type':ty}
    if norm: a['normalized']=True
    if mm: a['min'],a['max']=mm
    acc.append(a); return len(acc)-1
def order(T,n):  # 인덱스 지역성: 정점 재배열
    T=np.asarray(T); key=np.argsort(T.min(1),kind='stable'); return T[key]
prims=[]
for V_,N_,A_,T_,RR,mat in ((M['V'],M['N'],M['A'],M['T'],RB,0),(SV,M['SN'],M['SA'],ST,RS,1)):
    p=np.zeros((len(V_),4),np.int16); p[:,:3]=np.round((V_-c)/sc_*32767); n=np.zeros((len(V_),4),np.int8); n[:,:3]=np.round(N_/np.linalg.norm(N_,axis=1)[:,None]*127); col=np.full((len(V_),4),255,np.uint8); col[:,:3]=np.round(np.clip(A_,0,1)*255)[:,None]; I,w=top4(RR)
    prims.append({'attributes':{'POSITION':add(p,5122,'VEC3',True,34962,(p[:,:3].min(0).tolist(),p[:,:3].max(0).tolist())),'NORMAL':add(n,5120,'VEC3',True,34962),'COLOR_0':add(col,5121,'VEC4',True,34962),'JOINTS_0':add(I,5121,'VEC4',False,34962),'WEIGHTS_0':add(w,5121,'VEC4',True,34962)},'indices':add(T_.astype(np.uint16).ravel(),5123,'SCALAR',False,34963),'material':mat})
# ---- 팔 방향별 살 모양 보정 (fix.py) ----
from fix import solve_fix
FX=solve_fix(VF,TF,R,names,M['N'],u,P,S,top4)
at=FX.pop('at'); ex={'index':add(at.astype(np.uint16),5123,'SCALAR'),'position':[],'normal':[]}
for dp,dn in FX.pop('shapes'):
    q=np.zeros((len(at),4),np.int16); q[:,:3]=np.round(np.clip(dp/sc_,-1,1)*32767); ex['position'].append(add(q[:,:3].copy(),5122,'VEC3',True))
    q=np.zeros((len(at),3),np.int8); q[:]=np.round(np.clip(dn/2,-1,1)*127); ex['normal'].append(add(q,5120,'VEC3',True))
ex.update(FX)
ibm=np.stack([(np.linalg.inv(bind[n])@Q).T for n in names]).astype(np.float32).reshape(-1,16); ia=add(ibm,5126,'MAT4')
nodes=[{'name':n,'matrix':bind[n].T.ravel().round(7).tolist()} for n in names]
J={'asset':{'version':'2.0','generator':'gainlab sculpt'},'extensionsUsed':['KHR_mesh_quantization'],'extensionsRequired':['KHR_mesh_quantization'],'scene':0,'scenes':[{'nodes':list(range(len(names)+3))}],
 'nodes':nodes+[{'name':'body','mesh':0,'skin':0},{'name':'shorts','mesh':1,'skin':0}],'meshes':[{'name':'body','primitives':[prims[0]],'extras':{'fix':ex}},{'name':'shorts','primitives':[prims[1]]}],
 'skins':[{'joints':list(range(len(names))),'inverseBindMatrices':ia}],'materials':[{'name':'skin','pbrMetallicRoughness':{'baseColorFactor':[.36,.37,.40,1],'metallicFactor':0,'roughnessFactor':.45}},{'name':'shorts','pbrMetallicRoughness':{'baseColorFactor':[.6,.012,.02,1],'metallicFactor':0,'roughnessFactor':.4}}],'accessors':acc,'bufferViews':views,'buffers':[{'byteLength':sum(map(len,bufs))}]}
J['scenes'][0]['nodes']=list(range(len(names)+2))
js=json.dumps(J,separators=(',',':')).encode(); js+=b' '*(-len(js)%4); bb=b''.join(bufs)
open('mannequin.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(bb))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(bb),b'BIN\0')+bb)
print('GLB',round((len(js)+len(bb))/1e6,2),'MB', 'bones',len(names),round(time.time()-t0,1),'s')
