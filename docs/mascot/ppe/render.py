import numpy as np, cv2, json, sys, math
cv2.setNumThreads(1)
W,H,FPS=1080,1920,30
D=json.load(open('time.json'));S=D['scenes'];TOT=D['total'];P=json.load(open('parts.json'))
def rd(f,grow=1):
    i=cv2.imread(f,-1).astype(np.float32)/255
    if i.shape[2]==3:i=np.dstack([i,np.ones(i.shape[:2],np.float32)])
    i[...,:3]*=i[...,3:];return i
A={n:rd(n+'.png') for n in P};BG=rd('el/bg.png')[...,:3];BG=cv2.resize(BG,(W,H))
E={}
def el(n):
    if n not in E:E[n]=rd('el/'+n+'.png')
    return E[n]
ss=lambda x:(lambda x:x*x*(3-2*x))(min(1,max(0,x)))
def back(x):
    x=min(1,max(0,x));c=1.6;return 1+(c+1)*(x-1)**3+c*(x-1)**2
# ---------- affine helpers
def M(tx=0,ty=0,r=0,sx=1,sy=None):
    sy=sx if sy is None else sy;a=math.radians(r);c,s=math.cos(a),math.sin(a)
    return np.array([[c*sx,-s*sy,tx],[s*sx,c*sy,ty],[0,0,1]])
def blend(dst,src,x,y,op=1):
    x,y=int(x),int(y);h,w=src.shape[:2];x0,y0=max(0,x),max(0,y);x1,y1=min(W,x+w),min(H,y+h)
    if x1<=x0 or y1<=y0:return
    q=src[y0-y:y1-y,x0-x:x1-x]*op;dst[y0:y1,x0:x1]=dst[y0:y1,x0:x1]*(1-q[...,3:])+q[...,:3]
def draw(dst,src,m,op=1,bend=None):
    """m: src->screen. bend=(pivot, radians at full reach, reach)"""
    h,w=src.shape[:2];c=m@np.array([[0,w,w,0],[0,0,h,h],[1,1,1,1]],float);pad=70 if bend else 2
    x0,x1=int(max(0,c[0].min()-pad)),int(min(W,c[0].max()+pad));y0,y1=int(max(0,c[1].min()-pad)),int(min(H,c[1].max()+pad))
    if x1<=x0 or y1<=y0:return
    mi=np.linalg.inv(m)
    if bend is None and abs(m[0,0])<.8: pass
    X,Y=np.meshgrid(np.arange(x0,x1,dtype=np.float32),np.arange(y0,y1,dtype=np.float32))
    u=(mi[0,0]*X+mi[0,1]*Y+mi[0,2]).astype(np.float32);v=(mi[1,0]*X+mi[1,1]*Y+mi[1,2]).astype(np.float32)
    if bend and abs(bend[1])>1e-3:
        (px,py),b,R=bend;du,dv=u-px,v-py;r=np.sqrt(du*du+dv*dv);th=-b*np.minimum(r/R,1.3)**1.4
        cs,sn=np.cos(th),np.sin(th);u=px+du*cs-dv*sn;v=py+du*sn+dv*cs
    q=cv2.remap(src,u,v,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)*op
    r=dst[y0:y1,x0:x1];r*=(1-q[...,3:]);r+=q[...,:3]
# ---------- mouth shapes from phonemes: (drop, upper lip, narrow, tongue)
V={}
def sv(k,*v):
    for p in k.split():V[p]=v
sv('m b p',-38,20,.06,0);sv('f v',-27,3,.02,0);sv('ɑ ɐ a æ',50,0,.02,1);sv('ʌ ə ɜ ɚ',30,0,.08,1);sv('ɛ e eɪ',34,0,-.05,1)
sv('ɪ i j',17,0,-.07,.6);sv('ɒ ɔ o',46,0,.26,.7);sv('u w',16,3,.42,0);sv('ʊ',20,2,.32,0);sv('ɹ ʃ ʒ',15,0,.24,.2)
sv('t d n s z l',13,0,-.02,.7);sv('θ ð',17,0,0,1);sv('k ɡ ŋ h',20,0,.02,.8)
REST=(0,0,0,0)
keys=[];
for p,a,d in D['ph']:
    if p in V:keys.append((a,a+d,V[p],p))
    elif p=='ː' and keys:keys[-1]=(keys[-1][0],a+d,*keys[-1][2:])
    elif p in 'ˈˌ':keys.append((a,a+d,None,p))
for i in range(len(keys)-2,-1,-1):
    if keys[i][2] is None:keys[i]=(keys[i][0],keys[i][1],keys[i+1][2] or REST,'')
n=int((TOT+1)*200);tr=np.zeros((n,4),np.float32)
for a,b,v,p in keys:
    # lips lead the sound slightly; closures get a minimum length so they read
    a-=.035;b-=.02
    if p in('m','b','p','f','v','u','w'):b=max(b,a+.085)
    tr[int(a*200):int(b*200)+1]=v
g=cv2.getGaussianKernel(17,3.6).astype(np.float32);tr=cv2.filter2D(tr,-1,g,borderType=cv2.BORDER_REPLICATE)
import wave
w_=wave.open('voice.wav');au=np.abs(np.frombuffer(w_.readframes(w_.getnframes()),np.int16)/32768.)
env=np.array([au[int(i*22050/200):int(i*22050/200)+441].mean() if i*110<len(au) else 0 for i in range(n)],np.float32);env=np.nan_to_num(env);env/=np.percentile(env,98)
beat=cv2.GaussianBlur(env[:,None],(1,0),sigmaX=0.01,sigmaY=18)[:,0] if 0 else np.convolve(env,np.hanning(60)/30,'same')
at=lambda arr,t:arr[min(n-1,max(0,int(t*200)))]
# ---------- face warp
HATX,HATY=424,-213
FX,FY,FW,FH=585,225,445,500;body=A['Body'];VEST=rd('Vest.png');HAT=rd('Hat.png')
xs=np.arange(FX,FX+FW,dtype=np.float32);ys=np.arange(FY,FY+FH,dtype=np.float32);GX,GY=np.meshgrid(xs,ys)
BX=[585,650,684,723,768,812,848,893,1030];BY=[440,456,494,509,524.5,531.5,521,503,480]
def bite(x):return np.interp(x,BX,BY).astype(np.float32)
_b=cv2.GaussianBlur(np.interp(np.arange(500,1100),BX,BY).astype(np.float32)[None],(31,1),6)[0]
bite=lambda x:np.interp(x,np.arange(500,1100),_b).astype(np.float32)
def poly(pts,f=1.2):
    m=np.zeros((1254,1254),np.uint8);cv2.fillPoly(m,[np.int32(pts)],255,cv2.LINE_AA);return (cv2.GaussianBlur(m,(0,0),f).astype(np.float32)/255)
GL=poly([(490,345),(495,328),(585,300),(610,298),(690,308),(790,346),(850,355),(960,368),(1010,395),(1016,408),(1012,440),(1000,440),(985,480),(962,489),(900,480),(858,455),(838,400),(815,374),(795,378),(778,425),(750,438),(690,433),(625,412),(607,390),(597,335),(500,350)])
LAB=np.zeros((1254,1254),np.float32)
# clean skin: label, latch and glasses painted out, so nothing drags along when the skin moves
_d=lambda m,k:cv2.dilate((m>.02).astype(np.uint8),np.ones((k,k)))
_h=np.maximum(_d(GL,15),_d(LAB,17));_h[:, :500]=0
_u=(body[...,:3].clip(0,1)*255).astype(np.uint8);_c=cv2.inpaint(cv2.resize(_u,None,fx=.5,fy=.5),cv2.resize(_h,None,fx=.5,fy=.5,interpolation=cv2.INTER_NEAREST),4,cv2.INPAINT_TELEA)
_c=np.minimum(cv2.GaussianBlur(cv2.resize(_c,(1254,1254)),(0,0),3).astype(np.float32)/255,.13)
_n=cv2.GaussianBlur(np.random.default_rng(1).normal(0,1,(1254,1254)).astype(np.float32),(0,0),1.1)*.045;_c=(_c+_n[...,None]).clip(0,1)
_m=cv2.GaussianBlur(_h.astype(np.float32),(0,0),2)[...,None]
skin=body.copy();skin[...,:3]=skin[...,:3]*(1-_m)+_c*_m
LOW=lambda x:np.interp(x,[655,684,700,723,768,812,830,860,893],[0,33,43,43,41,31,23,13,0]).astype(np.float32)
UPP=lambda x:np.interp(x,[655,684,723,768,812,848,893],[0,38,35,34,32,19,0]).astype(np.float32)
f=lambda m:m[FY:FY+FH,FX:FX+FW,None]
face0=body[FY:FY+FH,FX:FX+FW].copy();GLf,LABf=f(GL),f(LAB)
br1=poly([(650,300),(658,272),(690,252),(720,251),(765,276),(797,310),(803,345),(780,343),(700,310),(652,306)],1.5);br2=poly([(830,350),(838,328),(880,312),(925,312),(950,328),(961,350),(958,372),(900,360),(832,356)],1.5)
def face(drop,up,nar,tong,brow,brow2,gdy):
    c=772.;hw=121.
    dx=GX-c;rr=np.abs(dx)/hw;vy=(GY-512)/95.
    fall=np.exp(-np.maximum(0,rr-.75)**2*3.2)*np.exp(-np.maximum(0,np.abs(vy)-.7)**2*2.5)
    U=c+dx*(1+nar*fall);b=bite(U);s=np.abs(U-c)/hw;wt=np.clip(1-s**2.6,0,1).astype(np.float32)
    v=GY-b;cl=max(0,-drop/36);D_=drop*wt if drop>=0 else -cl*LOW(U);src=v.copy()
    below=v>=0
    def fo(q):return np.where(q<48,1,np.exp(-((q-48)/62.)**2))
    q=np.maximum(0,v-D_)
    for _ in range(7):q=np.maximum(0,v-D_*fo(q))
    # upper lip slides down over the teeth when closing
    upw=up/20*UPP(U)*np.exp(-(np.maximum(0,-v-42)/24.)**2)
    src=np.where(below,q,v-upw)
    if drop<0: src=np.where(below,np.maximum(0,v-D_*fo(np.maximum(0,v))),v-upw)
    o=cv2.remap(skin,U.astype(np.float32),(b+src).astype(np.float32),cv2.INTER_LINEAR)
    if cl>.05:o[...,:3]*=1-(.75*cl*np.exp(-(v/2.6)**2)*(np.abs(U-c)<112))[...,None]
    if drop>1:
        gap=np.clip(np.minimum(v+.7,D_-v+.7),0,1)*(wt>0)
        h=np.clip(v/np.maximum(D_,1),0,1);cav=np.zeros(o.shape,np.float32);cav[...,3]=1
        base=np.array([.035,.03,.10]);cav[...,:3]=base*(0.5+.9*h[...,None])
        ty=1-(.62*tong)*np.sqrt(np.clip(1-((U-c+4)/70)**2,0,1));t=np.clip((h-ty)*D_/5+.0,0,1)*(tong>.05)*(np.abs(U-c+4)<70)
        sh=np.clip(.55+.5*(h-ty)/np.maximum(1-ty,.05),0,1)*(1-.22*np.exp(-((U-c+4)/6)**2));tc=np.array([.36,.34,.80])*sh[...,None]
        cav[...,:3]=cav[...,:3]*(1-t[...,None])+tc*t[...,None]
        cav[...,:3]*=np.clip(v/7,.25,1)[...,None]
        o=o*(1-gap[...,None])+cav*gap[...,None]
    o=o*(1-LABf)+face0*LABf
    for m,dy,rot,pv in((br1,brow,brow*.25,(725,300)),(br2,brow2,-brow2*.25,(900,340))):
        if abs(dy)>.2:
            R=cv2.getRotationMatrix2D(pv,rot,1);R[1,2]-=dy;lay=np.dstack([body[...,:3]*m[...,None],m])[225:460,585:1030]
            T=np.array([[1,0,585],[0,1,225],[0,0,1.]]);R3=np.linalg.inv(T)@np.vstack([R,[0,0,1]])@T
            q=cv2.warpAffine(lay,R3[:2],(445,235));o[:235]=np.dstack([o[:235,:,:3]*(1-q[...,3:])+q[...,:3],o[:235,:,3]])
    g=np.dstack([face0[...,:3]*GLf,GLf]);
    if abs(gdy)>.1:g=cv2.warpAffine(g,np.float32([[1,0,0],[0,1,gdy]]),(FW,FH))
    o[...,:3]=o[...,:3]*(1-g[...,3:])+g[...,:3];return o
# ---------- arm schedule
SEQ={0:[('horns','point_up')],1:[('point','hip'),('palm','hip'),('thumb','fist')],2:[('palm','hip'),('point','hip'),('point','palm'),('palm','palm')],3:[('shrug','palm'),('point','fist')],
4:[('point','hip'),('palm','hip'),('thumb','point'),('point','fist')],5:[('palm','hip'),('point','fist'),('point','hip')],6:[('shrug','palm'),('palm','hip'),('thumb','fist'),('shrug','palm'),('point','hip'),('thumb','point')],
7:[('shrug','palm'),('point','fist')],8:[('horns','hip'),('palm','palm'),('point','hip'),('point','fist'),('thumb','hip')],9:[('palm','hip'),('point','fist'),('shrug','palm'),('thumb','hip')],
10:[('palm','palm'),('point','hip'),('point','fist'),('palm','hip')],11:[('point','point'),('palm','fist'),('point','palm')],12:[('palm','hip'),('point','fist'),('shrug','palm')],
13:[('horns','hip'),('palm','palm')],14:[('thumb','hip'),('horns','fist')]}
EV={'R':[(-9,'wave')],'L':[(-9,'fist')]}
def add(side,t,a):
    if EV[side][-1][1]!=a:EV[side].append((t,a))
add('R',3.15,'wave');
for i,s in enumerate(S):
    ts=D['sents'][i];q=SEQ[i]
    if i==0:add('L',4.0,'hip');add('R',ts[-1]+.9,'horns');add('L',ts[-1]+1.0,'palm');continue
    for k,(r,l) in enumerate(q):
        if len(ts)>=len(q) or k==0:t=ts[min(len(ts)-1,round(k*len(ts)/len(q)))]-.12
        else:t=s['vs']+k*(s['ve']-s['vs'])/len(q)
        add('R',t,r);add('L',t+.13,l)
# rest angles, attach points on the body
AR={'horns':11,'wave':-6,'palm':0,'point':2,'thumb':2,'shrug':0};AL={'point':0,'fist':0,'hip':0,'palm':0}
ATR={'horns':(1020,585),'wave':(1024,585),'palm':(1026,590),'point':(1024,590),'thumb':(1028,590),'shrug':(1026,610)};ATL={'point':(380,474),'fist':(374,455),'hip':(376,462),'palm':(372,508)}
def arm(side,t):
    ev=EV[side];i=max(k for k,e in enumerate(ev) if e[0]<=t);t0,name=ev[i];sg=1 if side=='R' else -1;a=(AR if side=='R' else AL)[name];z=1
    q=t-t0
    if t0>-5: a+=sg*46*math.exp(-8.5*q)*math.cos(11*q);z=.86+.14*ss(q/.16)
    if i+1<len(ev):
        r=ev[i+1][0]-t
        if r<.26:
            k=ss(1-r/.26);a+=sg*(52*k-9*math.sin(math.pi*min(1,(1-r/.26)*1.6)) );z*=1-.14*k
    a+=2.2*math.sin(t*1.9+(0 if sg>0 else 1.3))-sg*7*float(at(beat,t))
    if name=='wave':a+=15*math.sin((t-t0)*8.6)*ss((q-.15)/.3 if t0>-5 else 1)
    if name=='horns':a+=6*math.sin(t*7.5)
    if name=='point':a+=sg*4*math.sin(t*3.6)
    if name=='fist':a+=5*math.sin(t*3.1)
    return name,a,z
def armb(side,t):
    n_,a,z=arm(side,t);n0,a0,_=arm(side,t-.05);v=(a-a0) if n0==n_ else 0
    return n_,a,z,math.radians(-max(-26,min(26,v*1.5)))+(math.radians(12*math.sin(t*8.6-1.1)) if n_=='wave' else math.radians(3*math.sin(t*2.3)))
# ---------- placement
IN,BR=2.35,2.0;OUT=TOT-2.1
def place(t):
    t=max(0,t)
    def tgt(i):
        s=S[i]
        if 'img' in s:return (320,1745,.555)
        c=len(s.get('cards',[]))
        return (540,1775,.70 if c else .77)
    i=max(k for k,s in enumerate(S) if s['start']<=t);p=tgt(i);q0=tgt(i-1) if i else p;k=ss((t-S[i]['start'])/.75)
    x,y,z=[a+(b-a)*k for a,b in zip(q0,p)]
    if t<IN:u=t/IN;x=-620+(540+620)*(1-(1-u)**2.1)
    if t>OUT:u=(t-OUT)/2.1;x+=1500*u**2.1-70*math.sin(math.pi*min(1,u*2.6))*(u<.385)
    return x,y,z
def spring(q,w=11,d=5):return math.exp(-d*q)*math.sin(w*q) if q>0 else 0
def casey(img,t):
    x,y,z=place(t);vx=(place(t+.02)[0]-place(t-.02)[0])/.04/z   # px/s in puppet units
    sk=ss((abs(vx)-120)/300);going=t<BR or t>OUT+.25
    i=max(k for k,s in enumerate(S) if s['start']<=t);bt=float(at(beat,t));m=at(tr,t)
    # little hop on some scene changes
    hop=0;sq=0
    if 0<i<14:
        q=(t-S[i]['start']-.1)/.42
        if 0<q<1 and 'img' not in S[i]:hop=-46*math.sin(math.pi*q)
        sq=.045*spring(t-S[i]['start']-.52,16,8)-.03*math.sin(math.pi*min(1,max(0,(t-S[i]['start']+.12)/.22)))
    if t>=S[14]['start'] and OUT-2.2<t<OUT-1.3:q=(t-OUT+2.2)/.9;hop=-60*abs(math.sin(math.pi*2*q))*(1-.4*q)
    ph=2*math.pi*t/.92;push=math.sin(ph)
    lean=max(-9,min(9,vx*.0065))+(-11*spring(t-BR,8,4.2) if t>BR else 0)
    bob=7*math.sin(t*2.5)-9*bt+9*(1-math.cos(2*ph))/2*sk*going
    rot=lean+1.5*math.sin(t*1.25)+1.1*math.sin(t*.7+2)+1.6*bt*math.sin(t*3.1)+2.5*push*sk*going
    swx=9*math.sin(t*1.25)
    G=M(x,y+hop*z,0,z)@M(-660,-1195)
    B=G@M(660+swx,820+bob+4,rot*.8,1-sq*.6,1+sq)@M(-660,-820)
    # shadow
    sh=np.zeros((90,700),np.float32);cv2.ellipse(sh,(350,45),(300,26),0,0,360,.62,-1);sh=cv2.GaussianBlur(sh,(0,0),13);k=z/.82*(1+hop/300)
    sh=cv2.resize(sh,None,fx=k*1.12,fy=k);blend(img,np.dstack([np.zeros(sh.shape+(3,),np.float32),sh]),x-sh.shape[1]/2+10,y-sh.shape[0]/2-4*z)
    # speed streaks
    if sk*going>.05 and abs(vx)>200:
        rng=np.random.default_rng(5)
        for j in range(9):
            yy=y-z*(120+980*rng.random());L=(180+340*rng.random())*min(1,abs(vx)/1500);xx=x-z*(330+260*rng.random())-((t*900+j*173)%240)
            r=np.zeros((9,max(8,int(L)),4),np.float32);r[2:7]=np.linspace(0,1,r.shape[1])[None,:,None]*np.array([.75,1,.75,1])*.5;blend(img,r,xx-L,yy)
    def limb(n,B_,at_,a,zz=1,bend=0,reach=330):
        p=P[n];s=p['scale']*zz;px=p['pivot'];draw(img,A[n],B_@M(at_[0],at_[1],a,s)@M(-px[0],-px[1]),1,(px,bend,reach/p['scale']) if bend else None)
    # legs: planted on the floor, body moves over them; back leg pushes while skating
    r1=3*math.sin(t*1.25+.6);roll=5*math.sin(t*1.25)
    if going:
        limb('LegKick',B,(590,790),-6+17*push,1,math.radians(8*math.cos(ph)),300)
        limb('LegR',G,(790+swx*.5,812),-1.5*push+1)
    else:
        limb('LegL',G,(552-roll,805),r1*.5+(6*spring(t-BR,9,5)));limb('LegR',G,(808+roll,812),-r1*.5)
    n_,a,zz,bd=armb('R',t);limb('R_'+n_,B,ATR[n_],a,zz,bd)
    # body with live face
    br=3+4*bt+1.5*math.sin(t*.9);k=math.sin(t*.37)
    if any(0<t-q<.45 for s in D['sents'] for q in s):br+=5*math.sin(math.pi*min(1,min(t-q for s in D['sents'] for q in s if q<t)/.45))
    sm=body.copy();sm[FY:FY+FH,FX:FX+FW]=face(float(m[0]),float(m[1]),float(m[2]),float(m[3]),br-3,(br-3)*(1+.5*k),2*math.sin(t*2.5)-3*bt)
    draw(img,sm,B);draw(img,VEST,B)
    # hat: sits on the case, with a little lag and bounce of its own
    hw=.5*math.sin(t*2.5-.9)-max(-3,min(3,vx*.003))+(1.6*spring(t-S[i]['start']-.55,15,6) if i else 0);hl=-max(0,-hop)*.10
    draw(img,HAT,B@M(748,150+hl,hw)@M(-748,-150)@M(HATX,HATY))
    limb('Tag',B,(428,662),-rot*1.1+5*math.sin(t*2.5-.6)+max(-14,min(14,vx*.012)))
    n_,a,zz,bd=armb('L',t);limb('L_'+n_,B,ATL[n_],a,zz,bd)
    # brake spray
    q=t-BR
    if 0<q<.7:
        rng=np.random.default_rng(3)
        for j in range(60):
            vx_,vy_=300+900*rng.random(),-520*rng.random()-60;px,py=x+240*z+vx_*q*.6,y-12+vy_*q+1300*q*q
            if py<y+10:cv2.circle(img,(int(px*16),int(py*16)),int((2+4*rng.random())*16),(.75,1,.85),-1,cv2.LINE_AA,4)
def scene(img,t,i,back_):
    s=S[i];u=t-s['start'];rem=s['start']+s['t']-t;op=ss(u/.35)*(ss(rem/.25) if i<14 else 1)
    if op<=0:return
    if back_:
        ti=el(f't{i}');blend(img,ti,0,70-40*(1-ss(u/.45)),op)
        cs=s.get('cards',[]);n_=len(cs);ts=D['sents'][i];vs,ve=s['vs'],s['ve']
        for k in range(n_):
            t0=ts[1]+.05+k*(ve-ts[1])*.74/(n_-1)
            if n_>4:t0=vs+1.4+k*(ve-vs-3)/n_
            q=(t-t0)/.62
            if q<=0:continue
            c=el(f'c{i}_{k}');h_=[el(f'c{i}_{j}').shape[0] for j in range(n_)]
            if n_>4:cx=290 if k%2==0 else 790;cy=330+(k//2)*(max(h_)+22)+60
            else:cx=540;cy=310+sum(h_[:k])+20*k+h_[k]/2
            e=back(q);l=ss(q*1.1);sc_=.15+.85*e;X=540+(cx-540)*l;Y=1010+(cy-1010)*l-150*math.sin(math.pi*min(1,q))*(1-l)
            draw(img,c,M(X,Y,(-14 if k%2 else 14)*(1-l),sc_)@M(-c.shape[1]/2,-c.shape[0]/2),min(1,q*5)*op)

# ---------- live phone: real app screens in step with the voice
TK=json.load(open('track.json'));IT=[x[0] for x in TK['imgs']];_sc={}
import bisect
FI=[i for i,s in enumerate(S) if 'img' in s];PH0=S[FI[0]]['start'];PH1=S[FI[-1]]['start']+S[FI[-1]]['t']
SW,SHH=568,1155;PW,PHH=SW+32,SHH+32;KX=SW/390
def rr(w,h,r):
    m=np.zeros((h*2,w*2),np.uint8);r*=2;cv2.rectangle(m,(r,0),(w*2-1-r,h*2-1),255,-1);cv2.rectangle(m,(0,r),(w*2-1,h*2-1-r),255,-1)
    for c in((r,r),(w*2-1-r,r),(r,h*2-1-r),(w*2-1-r,h*2-1-r)):cv2.circle(m,c,r,255,-1)
    return cv2.resize(m,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32)/255
MO=rr(PW,PHH,66);MI=rr(SW,SHH,50)
def screen(t):
    f=TK['imgs'][max(0,bisect.bisect_right(IT,t)-1)][1]
    if f not in _sc:
        if len(_sc)>6:_sc.clear()
        q=cv2.imread(f).astype(np.float32)/255;_sc[f]=(q,cv2.resize(q,(SW,SHH),interpolation=cv2.INTER_AREA))
    return _sc[f]
def ring(img,x,y,q,k=1):
    """tap: dot lands, ring spreads"""
    if not -.45<q<.6:return
    lay=np.zeros((240,240,4),np.float32);a=ss((q+.45)/.2) if q<0 else 1-ss((q-.25)/.35);g=np.array([.63,.94,.24])
    m=np.zeros((240,240),np.float32);cv2.circle(m,(120,120),int(34-(9*ss((q+.12)/.12) if q<0 else 9*(1-ss(q/.15)))),.62,-1,cv2.LINE_AA)
    if q>0:cv2.circle(m,(120,120),int(30+75*ss(q/.5)),.9*(1-ss(q/.55)),7,cv2.LINE_AA)
    cv2.circle(m,(120,120),36,.95,4,cv2.LINE_AA) if q<0 else None
    lay[...,3]=m;lay[...,:3]=g*m[...,None];blend(img,lay,x-120,y-120,a)
def phone(img,t):
    if not PH0<=t<PH1+.05:return
    q=(t-PH0-.45)/.8
    if q<=0:return
    e=back(q);l=ss(q);o=ss((PH1-.05-t)/.4);z=(.12+.88*e)*.99*(.15+.85*o);X=560+(735-560)*l;Y=1330+(925-1330)*l;op=min(1,q*5)*min(1,o*3)
    full,sm=screen(t);Z=None
    for zz in TK['zooms']:
        if zz[0]-.05<=t<zz[1]-.1:Z=zz
    kz=0 if Z is None else ss((t-Z[0]+.05)/.35)*ss((Z[1]-.1-t)/.25)
    c=np.zeros((PHH,PW,4),np.float32);c[...,:3]=np.array([.17,.16,.15])*MO[...,None];c[...,3]=MO
    s_=sm*(1-.45*kz);c[16:16+SHH,16:16+SW,:3]=c[16:16+SHH,16:16+SW,:3]*(1-MI[...,None])+s_*MI[...,None]
    if kz>.02:
        a=[int(16+Z[2]*KX),int(16+Z[3]*KX)];cv2.rectangle(c,tuple(a),(int(16+(Z[2]+Z[4])*KX),int(16+(Z[3]+Z[5])*KX)),(.63*kz,.94*kz,.24*kz,1),3,cv2.LINE_AA)
    m=M(X,Y+6*math.sin(t*1.6),-16*(1-l)+.7*math.sin(t*.9),z)@M(-PW/2,-PHH/2);draw(img,c,m,op)
    if kz<.5:
        for tt,x,y in TK['taps']:
            if -.45<t-tt<.6:p=m@np.array([16+x*KX,16+y*KX,1]);ring(img,p[0],p[1],t-tt)
    if kz>.01:
        zx,zy,zw,zh=Z[2:];sc_=min(1000/zw,600/zh,3.4);r3=full.shape[1]/390
        cr=full[int(zy*r3):int((zy+zh)*r3),int(zx*r3):int((zx+zw)*r3)];w,h=int(zw*sc_),int(zh*sc_);cr=cv2.resize(cr,(w,h),interpolation=cv2.INTER_AREA if sc_<r3 else cv2.INTER_CUBIC).clip(0,1)
        b=7;cd=np.zeros((h+2*b,w+2*b,4),np.float32);mo=rr(w+2*b,h+2*b,30);mi=rr(w,h,24)[...,None];cd[...,:3]=np.array([.63,.94,.24])*mo[...,None];cd[...,3]=mo
        cd[b:-b,b:-b,:3]=cd[b:-b,b:-b,:3]*(1-mi)+cr*mi
        p=m@np.array([16+(zx+zw/2)*KX,16+(zy+zh/2)*KX,1]);cx=p[0]+(540-p[0])*kz;cy=p[1]+(645-p[1])*kz;k=(KX*z/sc_)*(1-kz)+kz
        shd=np.zeros((h+160,w+160,4),np.float32);shd[80:-80,80:-80,3]=.7;shd=cv2.resize(cv2.GaussianBlur(cv2.resize(shd,None,fx=.25,fy=.25),(0,0),8),(w+160,h+160));draw(img,shd,M(cx,cy+16,0,k)@M(-w/2-80,-h/2-80),kz)
        m2=M(cx,cy,0,k)@M(-w/2-b,-h/2-b);draw(img,cd,m2,min(1,kz*3))
        for tt,x,y in TK['taps']:
            if -.45<t-tt<.6 and kz>=.5:p=m2@np.array([b+(x-zx)*sc_,b+(y-zy)*sc_,1]);ring(img,p[0],p[1],t-tt)
def frame(t):
    img=BG.copy();i=max(k for k,s in enumerate(S) if s['start']<=t);scene(img,t,i,True);phone(img,t)
    x,y,z=place(t);casey(img,t);return (img.clip(0,1)*255+.5).astype(np.uint8)
if __name__=='__main__':
    if sys.argv[1]=='still':
        ts=[float(x) for x in sys.argv[3:]];fr=[cv2.resize(frame(t),None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA) for t in ts];cv2.imwrite(sys.argv[2],np.hstack(fr))
    else:
        import subprocess
        k,n_=int(sys.argv[1]),int(sys.argv[2]);a0=float(sys.argv[3]) if len(sys.argv)>3 else 0;a1=float(sys.argv[4]) if len(sys.argv)>4 else TOT
        f0,f1=int(a0*FPS),int(a1*FPS);c=[f0+(f1-f0)*j//n_ for j in range(n_+1)]
        p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','fast','-threads','1','-crf','20','-pix_fmt','yuv420p',f'fr/s{k}.mp4'],stdin=subprocess.PIPE)
        for q in range(c[k],c[k+1]):p.stdin.write(frame(q/FPS).tobytes())
        p.stdin.close();p.wait()
