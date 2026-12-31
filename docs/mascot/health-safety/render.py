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
FX,FY,FW,FH=585,225,445,500;body=A['Body'];VEST=rd('Vest.png');HAT=rd('Hat.png');VEST2=rd('Vest2.png');HAT2=rd('Hat2.png')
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
SEQ={0:[('wave','hip'),('horns','palm')],1:[('palm','hip'),('point','fist'),('thumb','hip')],2:[('point','hip'),('palm','palm')],3:[('thumb','hip'),('horns','fist'),('palm','palm'),('point','hip')],
4:[('point','hip'),('shrug','palm'),('point','hip'),('palm','hip'),('shrug','palm')],5:[('point','hip'),('thumb','fist'),('palm','hip')],6:[('shrug','palm'),('palm','hip'),('palm','hip'),('thumb','hip')],
7:[('point','hip'),('thumb','fist'),('palm','palm'),('point','hip'),('horns','hip')],8:[('point','hip'),('palm','hip'),('point','fist'),('shrug','palm'),('shrug','palm'),('horns','hip')],9:[('point','hip'),('palm','palm'),('point','fist')],
10:[('point','hip'),('palm','hip'),('point','fist')],11:[('horns','hip'),('point','fist'),('shrug','palm'),('palm','hip'),('point','fist')],12:[('point','hip'),('palm','palm'),('point','fist')],
13:[('thumb','hip'),('point','hip'),('palm','palm')],14:[('thumb','hip'),('point','hip'),('palm','palm'),('point','fist')],15:[('point','fist'),('palm','palm'),('point','hip')],16:[('point','hip'),('palm','palm'),('point','fist')],
17:[('palm','hip'),('point','hip'),('point','hip')],18:[('horns','hip'),('thumb','palm')],19:[('thumb','hip')]}
# props: scene -> (picture, width, centre x, floor y)
PROP={1:('stop',330,860,1765),2:('clip',340,855,1770),4:('crate',400,835,1770),5:('crate',400,835,1770),7:('van',540,790,1770),8:('ladder',400,850,1775),9:('marquee',560,775,1775),10:('sock',430,880,1770),11:('power',380,850,1770),
12:('fork',520,795,1775),13:('cone',340,855,1780),14:('water',430,835,1775),15:('exting',290,880,1770),16:('aid',400,835,1770),17:('phone',360,855,1765)}
LIFT=6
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
        if i==LIFT:return (205,1745,.47)
        if i in PROP:return (330,1755,.60)
        c=len(s.get('cards',[]))
        return (540,1775,.70 if c else .77)
    i=max(k for k,s in enumerate(S) if s['start']<=t);p=tgt(i);q0=tgt(i-1) if i else p;k=ss((t-S[i]['start'])/.75)
    x,y,z=[a+(b-a)*k for a,b in zip(q0,p)]
    if t<IN:u=t/IN;x=-620+(540+620)*(1-(1-u)**2.1)
    if t>OUT:u=(t-OUT)/2.1;x+=1500*u**2.1-70*math.sin(math.pi*min(1,u*2.6))*(u<.385)
    return x,y,z
def spring(q,w=11,d=5):return math.exp(-d*q)*math.sin(w*q) if q>0 else 0
def casey(img,t,place=place,mate=None):
    x,y,z=place(t);vx=(place(t+.02)[0]-place(t-.02)[0])/.04/z   # px/s in puppet units
    sk=ss((abs(vx)-120)/300);going=t<BR or t>OUT+.25
    i=max(k for k,s in enumerate(S) if s['start']<=t);bt=float(at(beat,t));m=at(tr,t)
    if mate:bt=0;m=np.array(REST,np.float32)
    armb_=(lambda sd,t:mate(sd,t)) if mate else armb
    # little hop on some scene changes
    hop=0;sq=0
    if 0<i<19:
        q=(t-S[i]['start']-.1)/.42
        if 0<q<1 and 'img' not in S[i]:hop=-46*math.sin(math.pi*q)
        sq=.045*spring(t-S[i]['start']-.52,16,8)-.03*math.sin(math.pi*min(1,max(0,(t-S[i]['start']+.12)/.22)))
    if t>=S[19]['start'] and OUT-2.2<t<OUT-1.3:q=(t-OUT+2.2)/.9;hop=-60*abs(math.sin(math.pi*2*q))*(1-.4*q)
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
    n_,a,zz,bd=armb_('R',t);limb('R_'+n_,B,ATR[n_],a,zz,bd)
    # body with live face
    br=3+4*bt+1.5*math.sin(t*.9);k=math.sin(t*.37)
    if any(0<t-q<.45 for s in D['sents'] for q in s):br+=5*math.sin(math.pi*min(1,min(t-q for s in D['sents'] for q in s if q<t)/.45))
    sm=body.copy();sm[FY:FY+FH,FX:FX+FW]=face(float(m[0]),float(m[1]),float(m[2]),float(m[3]),br-3,(br-3)*(1+.5*k),2*math.sin(t*2.5)-3*bt)
    draw(img,sm,B);draw(img,VEST2 if mate else VEST,B)
    # hat: sits on the case, with a little lag and bounce of its own
    hw=.5*math.sin(t*2.5-.9)-max(-3,min(3,vx*.003))+(1.6*spring(t-S[i]['start']-.55,15,6) if i else 0);hl=-max(0,-hop)*.10
    draw(img,HAT2 if mate else HAT,B@M(748,150+hl,hw)@M(-748,-150)@M(HATX,HATY))
    limb('Tag',B,(428,662),-rot*1.1+5*math.sin(t*2.5-.6)+max(-14,min(14,vx*.012)))
    n_,a,zz,bd=armb_('L',t);limb('L_'+n_,B,ATL[n_],a,zz,bd)
    # brake spray
    q=t-BR
    if 0<q<.7:
        rng=np.random.default_rng(3)
        for j in range(60):
            vx_,vy_=300+900*rng.random(),-520*rng.random()-60;px,py=x+240*z+vx_*q*.6,y-12+vy_*q+1300*q*q
            if py<y+10:cv2.circle(img,(int(px*16),int(py*16)),int((2+4*rng.random())*16),(.75,1,.85),-1,cv2.LINE_AA,4)
def scene(img,t,i,back_):
    s=S[i];u=t-s['start'];rem=s['start']+s['t']-t;op=ss(u/.35)*(ss(rem/.25) if i<19 else 1)
    if op<=0:return
    if back_:
        ti=el(f't{i}');blend(img,ti,0,70-40*(1-ss(u/.45)),op)
        cs=s.get('cards',[]);n_=len(cs);ts=D['sents'][i];vs,ve=s['vs'],s['ve']
        for k in range(n_):
            t0=CUE[i][k]
            if n_>4:t0=vs+1.4+k*(ve-vs-3)/n_
            q=(t-t0)/.62
            if q<=0:continue
            c=el(f'c{i}_{k}');h_=[el(f'c{i}_{j}').shape[0] for j in range(n_)]
            if n_>4:cx=290 if k%2==0 else 790;cy=330+(k//2)*(max(h_)+22)+60
            else:cx=540;cy=310+sum(h_[:k])+20*k+h_[k]/2
            e=back(q);l=ss(q*1.1);sc_=.15+.85*e;X=540+(cx-540)*l;Y=1010+(cy-1010)*l-150*math.sin(math.pi*min(1,q))*(1-l)
            draw(img,c,M(X,Y,(-14 if k%2 else 14)*(1-l),sc_)@M(-c.shape[1]/2,-c.shape[0]/2),min(1,q*5)*op)

# ---------- card cues: when the matching words are spoken
import re
CW=json.load(open('cues.json'))
def when(i,w):
    q=re.split(r'(?<=[.!?])\s+',S[i]['text']);ts=D['sents'][i];e=ts[1:]+[S[i]['ve']]
    for x,a,b in zip(q,ts,e):
        if w in x:return a+(b-a)*x.index(w)/len(x)*.96
    raise SystemExit(f'cue not found {i} {w}')
CUE={int(i):[when(int(i),w)-.12 for w in ws] for i,ws in CW.items()}
PR={n:rd('pr/'+n+'.png') for n in {v[0] for v in PROP.values()}|{'trolley'}}
def shadow(img,cx,y,w,op=1):
    k=np.zeros((60,int(w*1.3)+40),np.float32);cv2.ellipse(k,(k.shape[1]//2,30),(int(w*.52),13),0,0,360,.65,-1);k=cv2.GaussianBlur(k,(0,0),9);blend(img,np.dstack([np.zeros(k.shape+(3,),np.float32),k]),cx-k.shape[1]/2,y-34,op)
def put(img,n,w,cx,y,rot=0,k=1,op=1,sq=0):
    p=PR[n];h_,w_=p.shape[:2];z=w/w_*k;draw(img,p,M(cx,y,rot,z*(1+sq),z*(1-sq))@M(-w_/2,-h_+4),op)
def props(img,t):
    for i,(n,w,cx,y) in PROP.items():
        s=S[i];same=lambda j:j in PROP and PROP[j][0]==n;a=s['start']+.35;b=s['start']+s['t']
        if not s['start']<=t<b:continue
        q=(t-a)/.5 if not same(i-1) else 2
        if q<=0:continue
        out=1 if same(i+1) else ss((b-t)/.28);k=back(min(1,q))*(.2+.8*out);sq=-.10*spring(t-a-.35,18,8) if q<2 or t-a<2 else 0
        shadow(img,cx,y,w*(.75 if n in('van','marquee','fork') else .62)*k,min(1,q)*out);rot=0;dx=0;dy=0
        if n=='sock':rot=1.6*math.sin(t*2.3)+.9*math.sin(t*5.1)
        if n=='van':dx=(1-ss((t-a)/.9))*620;k=out if out<1 else 1;dy=-1.5*abs(math.sin(t*9))
        if n=='fork':dx=(1-ss((t-a)/1.1))*560;k=out if out<1 else 1
        if n=='phone':dy=-20+7*math.sin(t*1.8);rot=2.5+1.2*math.sin(t*1.1)
        put(img,n,w,cx+dx,y+dy,rot,k,min(1,q*4)*min(1,out*3),sq)
# two-person lift
LS=S[LIFT];LT=D['sents'][LIFT];LE=LS['start']+LS['t'];CX=545
MI_=LT[1]+.25;UP=when(LIFT,'you both go')+.05;TR=LT[3]-.1;DN=LT[3]+1.15
def mplace(t):
    x=1500+(868-1500)*(1-(1-min(1,max(0,(t-MI_)/1.25)))**2.4)
    if t>LE-.35:x+=1100*((t-LE+.35)/.9)**2
    return x,1745,.47
def mate(sd,t):
    up=UP-.25
    if sd=='L':
        n='palm' if t>MI_+1.0 else 'fist';a=2*math.sin(t*1.7+1)-6*ss((t-UP)/.4)*(1-ss((t-DN)/.4));return n,a,1,0
    return ('thumb' if t>DN+.5 else 'point'),3*math.sin(t*1.5+2),1,0
def lift(img,t):
    if not LS['start']+.2<=t<LE+.05:return
    q=(t-LS['start']-.3)/.5;out=ss((LE-t)/.3)
    if q<=0:return
    h=150*ss((t-UP)/.55)*(1-ss((t-DN)/.45))+58*ss((t-DN)/.45);bob=3*math.sin(t*2.6)*ss((t-UP)/.5)*(1-ss((t-DN)/.3))
    wob=0
    for a in(LT[0]+.35,LT[0]+1.15):
        u=t-a
        if 0<u<.55:wob=5*math.sin(u*34)*math.sin(math.pi*u/.55)
    # trolley rolls in under the crate while they hold it
    dx=(1-ss((t-TR)/.95))*900
    if t>TR:shadow(img,CX+dx,1752,250,out);put(img,'trolley',330,CX+dx,1757,0,1,out)
    else:shadow(img,CX,1752,200*(1-.25*h/150),out*(1-.4*h/150))
    k=back(min(1,q))*(.2+.8*out);put(img,'crate',292,CX,1750-h+bob,wob*.35,k,min(1,q*4)*min(1,out*3),-.06*spring(t-DN-.42,18,8))
def frame(t):
    img=BG.copy();i=max(k for k,s in enumerate(S) if s['start']<=t);scene(img,t,i,True);props(img,t);lift(img,t)
    casey(img,t)
    if MI_-.05<t<LE+.6:casey(img,t,mplace,mate)
    return (img.clip(0,1)*255+.5).astype(np.uint8)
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
