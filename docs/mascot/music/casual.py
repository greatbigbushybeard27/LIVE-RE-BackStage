# relaxed, laid-back rock: clean picked guitar, soft crunch chords, lazy drums
from make import *
def casual(bars):
    t=T(88,.05);t.prog(0,27,86,34,60);t.prog(1,29,46,96,50);t.prog(2,33,100,64,15);t.prog(3,18,44,64,60);t.prog(4,26,66,88,70);t.prog(9,0,88,64,40)
    P=[['G','D','Em','C'],['C','G','D','D'],['Em','C','G','D']];lick=[(0,74),(.75,71),(1.5,69),(2,67),(3,69)];lick2=[(.5,67),(1,69),(1.5,71),(2.5,74),(3.25,71)]
    for b in range(bars):
        s=[0,0,1,0,2,1][(b//8)%6];r,q=ch(P[s][b%4]);o=b*4;v=near(r,q,55);v=v+[v[0]+12];root=28+(r-4)%12
        pat=(0,1,2,3,2,1,2,1) if b%2==0 else (0,2,3,2,1,2,3,2)
        for i,k in enumerate(pat):t.n(0,o+i*.5,v[k],.7,80 if i%4==0 else 66)
        for x,k,d in((0,0,1.3),(1.5,0,.4),(2,0,.9),(3,7,.45),(3.5,0,.4)):t.n(2,o+x,root+k,d,92)
        if b>=8:
            t.chord(1,o,[root+12,root+19,root+24],1.9,72,.02)
            if s:t.chord(1,o+2,[root+12,root+19,root+24],1.8,68,.02)
        if s:t.chord(3,o,near(r,q,57),3.9,58,0)
        if b%8 in(3,7) and b>=4:
            for x,n in(lick if b%16<8 else lick2):t.n(4,o+x,n,.6,78)
        for x in((0,2.5) if b%2==0 else (0,1.75,2.5)):t.n(9,o+x,K,.2,96)
        for x in(1,3):t.n(9,o+x,RS if s==0 and b<8 else SN,.2,86)
        for i in range(8):t.n(9,o+i*.5,51 if s==1 else HH,.1,64 if i%2==0 else 46)
        if b%8==7:
            for i,x in enumerate((38,47,45,43)):t.n(9,o+3+i*.25,x,.2,70+i*5)
        if b%8==0 and b:t.n(9,o,CR,1,72)
    return t
if __name__=='__main__':
    sec=float(sys.argv[1]);t=casual(int(sec*88/240)+2);t.save(sys.argv[2]+'.mid')
    subprocess.run(['fluidsynth','-ni','-q','-g','0.5','-r','48000','-F',sys.argv[2]+'.wav','/usr/share/sounds/sf2/FluidR3_GM.sf2',sys.argv[2]+'.mid'],check=True)
