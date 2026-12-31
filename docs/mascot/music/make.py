import mido,random,subprocess,sys
N={'C':0,'C#':1,'D':2,'Eb':3,'E':4,'F':5,'F#':6,'G':7,'Ab':8,'A':9,'Bb':10,'B':11}
Q={'':(0,4,7),'m':(0,3,7),'7':(0,4,7,10),'m7':(0,3,7,10),'5':(0,7,12),'9':(0,4,10,14),'M7':(0,4,7,11)}
def ch(s):
    r=s[:2] if s[:2] in N else s[:1];return N[r],Q[s[len(r):]]
def near(root,q,lo):  # close voicing whose notes sit in [lo,lo+12)
    return sorted({lo+((root+i-lo)%12) for i in q})
class T:
    def __init__(s,bpm,swing=0):s.bpm,s.sw,s.ev,s.r=bpm,swing,[],random.Random(3)
    def prog(s,c,p,vol,pan,rev=40):s.ev+=[(0,0,mido.Message('program_change',channel=c,program=p))]+[(0,0,mido.Message('control_change',channel=c,control=k,value=v)) for k,v in((7,vol),(10,pan),(91,rev))]
    def n(s,c,beat,note,d,v):
        f=beat%1
        if s.sw and abs(f-.5)<.01:beat+=s.sw
        if s.sw and (abs(f-.75)<.01 or abs(f-.25)<.01):beat+=s.sw/2
        b=max(0,beat+s.r.gauss(0,.006));v=int(max(1,min(127,v+s.r.gauss(0,4))));s.ev+=[(b,1,mido.Message('note_on',channel=c,note=int(note),velocity=v)),(b+max(.05,d),0,mido.Message('note_off',channel=c,note=int(note)))]
    def chord(s,c,b,ns,d,v,strum=.012,up=False):
        for k,x in enumerate(reversed(ns) if up else ns):s.n(c,b+k*strum,x,d,v)
    def save(s,f):
        m=mido.MidiFile(ticks_per_beat=960);t=mido.MidiTrack();m.tracks.append(t);t.append(mido.MetaMessage('set_tempo',tempo=mido.bpm2tempo(s.bpm)));l=0
        for b,_,x in sorted(s.ev,key=lambda e:(e[0],e[1])):k=int(b*960);t.append(x.copy(time=k-l));l=k
        m.save(f)
K,SN,CL,HH,HO,RS,CR,TM,CP=36,38,39,42,46,37,49,47,54
def fill(t,b):
    for i,(x,v) in enumerate([(38,70),(38,80),(50,88),(50,92),(47,94),(47,96),(43,102),(43,106)]):t.n(9,b+2+i*.25,x,.2,v)
def rock(bars):
    t=T(126);t.prog(0,29,72,30);t.prog(1,30,50,98);t.prog(2,34,100,64,10);t.prog(3,28,74,84);t.prog(4,18,40,50);t.prog(9,0,100,64,25)
    A=['E5','E5','D5','A5'];B=['A5','A5','D5','B5']
    for b in range(bars):
        s=(b//8)%3;c=(B if s==1 else A)[b%4];r,q=ch(c);o=b*4;root=40+(r-4)%12;pw=[root,root+7,root+12]
        if s!=2:
            for x,d in((0,.9),(1.5,.4),(2,.4),(3,.45),(3.5,.4)):t.chord(0,o+x,pw,d,88);t.chord(1,o+x,pw,d,74)
        else:
            for i in range(8):t.n(3,o+i*.5,root+(12 if i in(3,6) else 0),.22,84)
            t.chord(0,o,pw,3.6,70)
        for i in range(8):t.n(2,o+i*.5,root-12+(7 if i==7 else 0),.42,92 if i%2==0 else 80)
        if s==1:t.chord(4,o,near(r,(0,4,7) if c!='B5' else (0,7),57),3.9,60)
        if s!=2 and b%4==3:
            for i,x in enumerate((64,67,69,71)):t.n(3,o+2+i*.5,x,.4,92)
        for x in((0,1.5,2.5) if b%2==0 else (0,.5,2.5)):t.n(9,o+x,K,.2,108)
        if b%8!=7:
            for x in(1,3):t.n(9,o+x,SN,.2,106)
            for i in range(8):t.n(9,o+i*.5,HO if s==1 and i%2==0 else HH,.1,82 if i%2==0 else 62)
        else:t.n(9,o+1,SN,.2,106);fill(t,o)
        if b%8==0:t.n(9,o,CR,1,100)
    return t
def ska(bars):
    t=T(152,.06);t.prog(0,27,84,38,30);t.prog(1,16,58,90);t.prog(2,33,104,64,10);t.prog(3,61,72,72,50);t.prog(4,66,64,52,50);t.prog(9,0,96,64,25)
    P=[['C','Am','F','G'],['F','G','C','Am'],['C','C','F','G']]
    hook=[(0,67),(.5,69),(1.5,72),(2.5,69),(3,67)];hook2=[(0,65),(.5,67),(1.5,69),(2.5,67),(3,62)]
    for b in range(bars):
        s=(b//8)%3;r,q=ch(P[s][b%4]);o=b*4;root=36+(r%12);v=near(r,q,60)
        for i in range(4):t.chord(0,o+i+.5,v,.16,88,.008,True);t.chord(1,o+i+.5,v,.2,64,0)
        for x,k in zip(range(4),(0,q[1],7,(9 if q[1]==4 else 10))):t.n(2,o+x,root+k-(12 if root+k>50 else 0),.85,94)
        if s!=1 and b%4 in(0,2):
            for x,n in(hook if b%4==0 else hook2):t.n(3,o+x,n,.4,86);t.n(4,o+x,n-12,.4,78)
        if s==1 and b%2==1:
            for x in(0,.5,2):t.chord(3,o+x,v,.22,84,0)
        for x in(1,3):t.n(9,o+x,SN if b%8!=7 or x==1 else HH,.2,98)
        for x in(0,2):t.n(9,o+x,K,.2,96)
        for i in range(8):t.n(9,o+i*.5,HO if i%2 else HH,.1,66 if i%2 else 56)
        if b%8==7:fill(t,o)
        if b%8==0:t.n(9,o,CR,1,86)
    return t
def funk(bars):
    t=T(104,.04);t.prog(0,27,80,36);t.prog(1,4,78,84,50);t.prog(2,33,108,64,10);t.prog(3,61,58,64,50);t.prog(4,7,54,96,20);t.prog(9,0,98,64,20)
    P=[['Em7','A7','Em7','A7'],['CM7','D7','Em7','Em7']]
    for b in range(bars):
        s=(b//8)%2;r,q=ch(P[s][b%4]);o=b*4;root=28+(r-4)%12;v=near(r,q,62)
        for x,k,d in((0,0,.4),(.75,0,.2),(1.5,12,.2),(1.75,10,.2),(2.5,0,.3),(3,7,.3),(3.5,10,.25)):t.n(2,o+x,root+k,d,100)
        for x in(.5,1.25,1.5,2.75,3.25):t.chord(0,o+x,[n+5-5 for n in v[-3:]],.11,80,.006)
        t.chord(1,o,near(r,q,57),1.4,66,.01);t.chord(1,o+2.5,near(r,q,57),.6,60,.01)
        for i in range(8):
            if i in(1,3,4,6):t.n(4,o+i*.5+.25,root+24+(10 if i==4 else 0),.12,70)
        if s==1 and b%4>=2:
            for x in(0,.75,1.5):t.chord(3,o+x,[n+0 for n in v],.2,80,0)
        for x in(0,.75,2.25,2.5):t.n(9,o+x,K,.2,102)
        for x in(1,3):t.n(9,o+x,SN,.2,102);t.n(9,o+x,CL,.2,52)
        for i in range(16):t.n(9,o+i*.25,HO if i==14 else HH,.08,(76,42,60,42)[i%4])
        if b%8==0:t.n(9,o,CR,1,78)
    return t
def happy(bars):
    t=T(112);t.prog(0,25,96,40,45);t.prog(1,24,70,92,45);t.prog(2,32,98,64,15);t.prog(3,9,62,78,70);t.prog(4,48,34,64,80);t.prog(9,0,84,64,35)
    P=[['G','D','Em','C'],['C','G','Am','D']];mel=[(0,83),(1,86),(1.5,88),(2.5,86),(3,83)]
    for b in range(bars):
        s=(b//8)%2;r,q=ch(P[s][b%4]);o=b*4;root=36+r%12-(12 if r>=9 else 0);v=near(r,q,55);v=v+[v[0]+12]
        for x,u,g in((0,0,90),(1,0,80),(1.5,1,66),(2.5,1,72),(3,0,82),(3.5,1,66)):t.chord(0,o+x,v,.45,g,.018,bool(u))
        for i,k in enumerate((0,2,1,3,2,1,3,1)):t.n(1,o+i*.5,v[k]+12,.45,66)
        for x,k in((0,0),(1.5,0),(2,7),(3.5,0)):t.n(2,o+x,root+k,.6,90)
        t.chord(4,o,near(r,q,60),3.9,54,0)
        if b%4 in(0,1) and b>=4:
            for x,n in mel:t.n(3,o+x,near(r,q,n-6)[1]+(0 if x in(0,3) else 0),.5,70)
        for x in(0,2):t.n(9,o+x,K,.2,88)
        for x in(1,3):t.n(9,o+x,CL,.2,74)
        for i in range(8):t.n(9,o+i*.5,70,.1,54 if i%2 else 40)
    return t
A={'1-Backstage-rock':rock,'2-Cheeky-ska':ska,'3-Funky-groove':funk,'4-Sunny-acoustic':happy}
if __name__=='__main__':
    sec=float(sys.argv[1])
    for n,f in A.items():
        t=f(int(sec/60*T.__init__.__defaults__[0]+0)) if 0 else None
        bpm=f(1).bpm;t=f(int(sec*bpm/240)+2);t.save(n+'.mid')
        subprocess.run(['fluidsynth','-ni','-q','-g','0.5','-r','48000','-F',n+'.wav','/usr/share/sounds/sf2/FluidR3_GM.sf2',n+'.mid'],check=True)
