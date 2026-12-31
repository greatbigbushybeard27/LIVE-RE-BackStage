import sys,json,numpy as np,soundfile as sf,pyloudnorm as pl,subprocess
from numpy import convolve
trk,out,rig,L=sys.argv[1],sys.argv[2],sys.argv[3],float(sys.argv[4]);sr=48000
v,_=sf.read(rig+'/voice_hq.wav');n=int(L*sr);v=np.pad(v,(0,max(0,n-len(v))))[:n]
m,_=sf.read(trk+'.wav');m=m[:n];m*=10**((-19-pl.Meter(sr).integrated_loudness(m))/20)
# gain plan: full in the skate-in and exit, -6 dB between scenes, -14 dB while he talks
S=json.load(open(rig+'/time.json'))['scenes'];g=np.full(int(L*100)+1,-6.)
g[:int((S[0]['vs']-.25)*100)]=0
if L>S[-1]['ve']:g[int((S[-1]['ve']+.1)*100):]=0
for s in S:g[int(max(0,s['vs']-.25)*100):int((s['ve']+.1)*100)]=-14
k=np.hanning(45);g=convolve(np.pad(g,22,mode='edge'),k/k.sum(),'valid');G=10**(np.interp(np.arange(n)/sr,np.arange(len(g))/100,g)/20)
f=np.ones(n);f[:int(.1*sr)]=np.linspace(0,1,int(.1*sr));q=int(2*sr);f[-q:]=np.linspace(1,0,q)
bed=m*(G*f)[:,None];mix=bed+v[:,None]*.85;pk=abs(mix).max();mix=mix/max(1,pk/.95);sf.write(out+'.mix.wav',mix,sr,subtype='PCM_16')
db=lambda y,a,b:20*np.log10(np.sqrt(np.mean(y[int(a*sr):int(b*sr)]**2))+1e-9)
print(trk,'intro %.0f'%db(bed,.3,2.8),'| under speech: music %.0f voice %.0f'%(db(bed,4.6,8),db(v*.85,4.6,8)),'| peak %.2f'%pk)
if out.endswith('.mp3'):subprocess.run(['ffmpeg','-y','-loglevel','error','-i',out+'.mix.wav','-b:a','192k',out],check=True)
