import os;MATE=os.environ.get('MATE')
import cv2,numpy as np
from scipy.interpolate import splprep,splev
B=cv2.imread('../rigJ/Body.png',-1).astype(np.float32)/255;N=1254;K=2
rng=np.random.default_rng(4);G=lambda a,s:cv2.GaussianBlur(a,(0,0),s)
def poly(p):
    m=np.zeros((N*K,N*K),np.uint8);cv2.fillPoly(m,[np.int32(np.array(p,float)*K)],255,cv2.LINE_AA);return cv2.resize(m,(N,N),interpolation=cv2.INTER_AREA).astype(np.float32)/255
def line(p,w):
    m=np.zeros((N*K,N*K),np.uint8);cv2.polylines(m,[np.int32(np.array(p,float)*K)],False,255,int(w*K),cv2.LINE_AA);return cv2.resize(m,(N,N),interpolation=cv2.INTER_AREA).astype(np.float32)/255
def curve(p,n=160,s=0,per=False):
    p=np.array(p,float);t,_=splprep([p[:,0],p[:,1]],s=s,per=per,k=min(3,len(p)-1));return np.array(splev(np.linspace(0,1,n),t)).T
scoop=curve([(500,30),(499,180),(499,330),(506,450),(545,540),(620,592),(710,622),(800,634),(880,620),(950,580),(1000,505),(1019,400),(1030,280),(1040,160)])
hem=curve([(1053,600),(1046,685),(1020,742),(965,790),(880,806),(740,808),(600,806),(470,808),(400,806),(335,775),(296,735),(277,690)])
top_side=[(284,150),(312,138),(415,64),(440,30)]
out=np.concatenate([scoop,[(1070,165),(1084,205),(1079,300),(1066,480)],hem,[(277,600),(281,400),(278,215)],top_side])
V=poly(out)
ah=curve([(362,345),(396,365),(408,460),(398,555),(364,585),(330,560),(318,465),(328,372),(362,345)],per=True);AH=poly(ah);V=V*(1-AH)
# ---- height field: folds
h=np.zeros((N,N),np.float32)
def fold(p,w,a):
    global h
    h+=1.5*a*G(line(curve(p),w),w*.8)
for p,w,a in [([(500,470),(560,590),(600,700),(610,790)],9,5),([(640,610),(655,690),(640,795)],8,-4),([(1000,540),(965,650),(960,770)],9,5),([(930,600),(905,690),(915,790)],8,-4),
 ([(835,640),(830,710),(850,790)],7,3),([(400,590),(430,660),(425,780)],9,5),([(330,590),(345,680),(330,760)],8,5),([(300,560),(302,640),(312,720)],6,-4),([(400,350),(440,300),(480,290)],8,4),([(330,345),(312,290),(300,220)],8,4),
 ([(405,380),(440,420),(490,430)],8,-4),([(350,330),(362,270),(400,180)],9,5),([(405,520),(440,560),(500,560)],9,5),([(1030,300),(1040,360),(1050,470)],6,3),([(700,640),(735,700),(705,790)],7,-3)]:fold(p,w,a)
n=G(rng.normal(0,1,(N,N)).astype(np.float32),30);h+=n/n.std()*3.0
n=cv2.GaussianBlur(rng.normal(0,1,(N,N)).astype(np.float32),(0,0),sigmaX=13,sigmaY=48);h+=n/n.std()*1.5
D=cv2.distanceTransform((V>.5).astype(np.uint8),cv2.DIST_L2,5);h+=7*(1-np.exp(-D/6))
gx=cv2.Sobel(h,cv2.CV_32F,1,0,scale=.125);gy=cv2.Sobel(h,cv2.CV_32F,0,1,scale=.125)
X,Y=np.meshgrid(np.arange(N),np.arange(N));edge=460.
# plane normals blended round the corner column
k=1/(1+np.exp(-(X-edge)/11.));nx=-.78*(1-k)+.36*k-gx*1.1;ny=-gy*1.1-.02;nz=np.full((N,N),.75);q=np.sqrt(nx*nx+ny*ny+nz*nz);nx,ny,nz=nx/q,ny/q,nz/q
Lk=np.array([-.12,-.62,.78]);Lk/=np.linalg.norm(Lk);dif=np.clip(nx*Lk[0]+ny*Lk[1]+nz*Lk[2],0,1)
sh=.30+.86*dif;sh*=1-.16*np.clip((Y-520)/300,0,1)
cav=np.clip((G(h,9)-h)/5,0,1);sh*=1-.35*cav
base=np.array([.03,.36,1.0] if MATE else [.02,.93,.80],np.float32);col=base[None,None]*sh[...,None]   # BGR fluorescent yellow-green
col+=np.array([.10,.12,.10])*np.clip(dif-.82,0,1)[...,None]*2
wv=(np.sin(X*2.2+Y*.35)*np.sin(Y*2.2-X*.1)).astype(np.float32);col*=1+(.05*wv+.03*G(rng.normal(0,1,(N,N)).astype(np.float32),.8)*2)[...,None]
def over(c,m):
    global col;col=col*(1-m[...,None])+c*m[...,None]
def band(p,w,trim=5):
    c=curve(p);m=line(c,w);t=line(c,w+2*trim)
    over(np.array([.05,.85,.90] if MATE else [.05,.30,.98])*(sh*1.02)[...,None],t)
    spec=np.clip(.52+.62*(dif-.55)+.10*G(rng.normal(0,1,(N,N)).astype(np.float32),14)*14,0.25,1.0)*np.where(X<edge,.86,1)
    hx=.05*np.sin(X*1.5)*np.sin(Y*1.5+X*.8);over(np.dstack([spec*.99,spec,spec*.985])+hx[...,None],m)
    e=np.clip(line(c,w)-line(c,w-3),0,1)*.35;over(np.zeros(3),e)
band([(445,20),(447,200),(449,420),(449,640),(449,830)],26);band([(1050,150),(1046,300),(1036,480),(1022,620),(1006,800)],20,4)
band([(268,716),(330,742),(455,752),(700,757),(900,752),(1080,735)],27)
# zip
z=curve([(755,628),(757,690),(754,745),(752,812)]);over(np.array([.05,.06,.06]),line(z,9))
for i in range(0,200,4):
    y=630+i*.95
    if y<806:x=np.interp(y,z[:,1],z[:,0]);cv2.line(col,(int(x-2+2*(i//4%2)),int(y)),(int(x+1+2*(i//4%2)),int(y)),(.62,.64,.64),1,cv2.LINE_AA)
# edging
E=np.array([.07,.075,.07])
for c,w in((scoop,9),(np.vstack([ah,ah[:3]]),11),(hem,8)):
    m=line(c,w);ln=line(c-np.array([0,1.5]),w*.35);over(E,m);over(np.array([.26,.27,.25]),G(ln,1)*.7)
# stitching
st=np.zeros((N*K,N*K),np.uint8)
for c,off in((scoop,(0,0)),):
    d=np.gradient(c,axis=0);d/=np.linalg.norm(d,axis=1)[:,None];q=c+np.stack([-d[:,1],d[:,0]],1)*10
    L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]);s=np.arange(0,L[-1],7.);a=np.stack([np.interp(s,L,q[:,i]) for i in(0,1)],1);b=np.stack([np.interp(s+4,L,q[:,i]) for i in(0,1)],1)
    for u,v in zip(a,b):cv2.line(st,tuple(int(x*K) for x in u),tuple(int(x*K) for x in v),255,3,cv2.LINE_AA)
over(np.array([.02,.14,.42] if MATE else [.02,.42,.38]),cv2.resize(st,(N,N),interpolation=cv2.INTER_AREA).astype(np.float32)/255*.75)
# Casey name badge, sewn on
bd=B[...,:3]*B[...,3:];src=np.float32([(735,632),(996,562),(998,652),(740,716)]);cx,cy=888,686;s=.68;dst=(src-src.mean(0))*s+np.array([cx,cy]);dst[:,1]-=(dst[:,0]-cx)*-.13
P=cv2.getPerspectiveTransform(src,np.float32(dst));Z=cv2.warpPerspective(np.clip(bd*1.12,0,1),P,(N,N),flags=cv2.INTER_AREA)
rr=curve([(752,634),(860,601),(982,565),(994,574),(995,640),(985,651),(860,688),(752,715),(740,706),(738,650),(752,634)],per=True)
bm=cv2.warpPerspective(G(cv2.erode(poly(rr),np.ones((9,9))),1),P,(N,N));bs=G(np.roll(bm,(4,2),(0,1)),4)*.5;bm=bm*0 if MATE else bm;bs=bs*0 if MATE else bs;over(np.zeros(3),bs*(1-bm));over(Z,bm)
col=np.clip(col,0,1);A=np.clip(V+line(scoop,7)*poly([(480,30),(1080,30),(1080,650),(480,650)]),0,1)*(1-AH)+line(np.vstack([ah,ah[:3]]),11)*AH;A=np.clip(A,0,1)
# keep the strap ends inside the case outline at the top; hem may hang just past it

# radio sits on top of the vest
def rc(p):return poly(p)
R=np.maximum.reduce([rc(curve([(541,478),(545,462),(558,458),(571,465),(574,476),(568,486),(560,489),(541,482),(541,478)],per=True)),rc([(545,482),(560,487),(537,585),(532,612),(501,603),(505,583),(511,581)]),rc([(569,496),(571,486),(580,483),(588,489),(588,500),(583,504),(569,585),(575,589),(571,612),(573,621),(543,612),(550,583),(556,583)]),
 rc(curve([(500,606),(540,611),(576,623),(584,634),(582,650),(563,745),(556,775),(545,790),(520,791),(478,783),(469,775),(472,740),(482,690),(468,672),(474,630),(482,610),(500,606)],per=True))])
R=G(R,.6);rs=G(np.roll(np.maximum(R,0),(7,-5),(0,1)),7)*.6*(1-R);col=col*(1-(rs*A)[...,None]);col=col*(1-R[...,None])+B[...,:3]*R[...,None];A=np.maximum(A,R*(B[...,3]))
O=np.dstack([col,A]);cv2.imwrite('mate/Vest.png' if MATE else 'Vest.png',(O*255+.5).astype(np.uint8))
# shadow of the cloth on the case
S=G(np.roll(A,(6,3),(0,1)),6)*.65*B[...,3];np.save('vshadow.npy',S)
b=B.copy();g=np.zeros((N,N),np.uint8);g[578:735,586:728]=1;cv2.fillPoly(g,[np.int32([(728,632),(990,552),(1006,560),(1003,745),(728,745)])],1)
g=cv2.dilate(g,np.ones((25,25),np.uint8));g[:,1000:]=0;g[:572]=0
u=(b[...,:3]*255).astype(np.uint8);hf=cv2.inpaint(cv2.resize(u,None,fx=.5,fy=.5),cv2.resize(g,None,fx=.5,fy=.5,interpolation=cv2.INTER_NEAREST),4,cv2.INPAINT_TELEA);f_=np.minimum(cv2.GaussianBlur(cv2.resize(hf,(N,N)),(0,0),3).astype(np.float32)/255,.13)
f_=np.clip(f_+(G(rng.normal(0,1,(N,N)).astype(np.float32),1.1)*.045)[...,None],0,1);gm=G(g.astype(np.float32),2)[...,None];b[...,:3]=b[...,:3]*(1-gm)+f_*gm
cv2.imwrite('mate/BC.png' if MATE else 'BodyClean.png',(b*255+.5).clip(0,255).astype(np.uint8))
b[...,:3]*=(1-S*(1-A))[...,None];b[...,3]=b[...,3]
o=b[...,:3]*b[...,3:];a=b[...,3:];o=o*(1-A[...,None])+col*A[...,None];a=a*(1-A[...,None])+A[...,None]
np.save('comp.npy',np.dstack([o,a]))

# ---- bake puppet layers: hat with shadow on case and vest
h=cv2.imread('hat_y.png' if MATE else 'hat1.png',-1).astype(np.float32)/255;h[...,:3]*=h[...,3:];ys,xs=np.where(h[...,3]>.02);h=h[ys.min():ys.max()+1,xs.min():xs.max()+1]
w=640;h=cv2.resize(h,None,fx=w/h.shape[1],fy=w/h.shape[1],interpolation=cv2.INTER_AREA);x,y=748-w//2,186-h.shape[0]
T=260;m=np.zeros((N+T,N),np.float32);m[y+T:y+T+h.shape[0],x:x+w]=h[...,3];sh=(G(np.roll(m,16,0),12)*.75)[T:]
b[...,:3]*=(1-sh)[...,None];cv2.imwrite('mate/Body.png' if MATE else 'Body.png',(b*255+.5).clip(0,255).astype(np.uint8))
O[...,:3]*=(1-sh)[...,None];cv2.imwrite('mate/Vest.png' if MATE else 'Vest.png',(O*255+.5).clip(0,255).astype(np.uint8))
h=cv2.copyMakeBorder(h,4,4,4,4,cv2.BORDER_CONSTANT);u=h.copy();u[...,:3]/=np.maximum(u[...,3:],1e-4);cv2.imwrite('mate/Hat.png' if MATE else 'Hat.png',(u*255+.5).clip(0,255).astype(np.uint8));print('hat at',x-4,y-4,h.shape)
