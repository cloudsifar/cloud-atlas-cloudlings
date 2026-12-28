#!/usr/bin/env python3
"""Plays eleven of the game's sounds on recorded notes, and writes them to public/sounds/ (ADR 0069).

The notes are from two CC0 libraries by Versilian Studios, which this script fetches one file at a
time from GitHub, about 60 of their 7,000 files:

    git clone --bare --depth 1 --filter=blob:none https://github.com/sgossner/VCSL.git
    git clone --bare --depth 1 --filter=blob:none https://github.com/sgossner/VSCO-2-CE.git
    python3 tools/sounds/make.py <folder holding both clones>

It needs Python with numpy and scipy, git and ffmpeg. The libraries name every note an octave
below its real pitch; the names here in `tp`, `hn`, `tb`, `chime` and `tube` are the real ones.
Everything is in B flat major, so any two sounds can play at once.
"""
import os, subprocess, sys, tempfile
import numpy as np
from scipy import signal
SR=44100
def load(path):
    """Any wav, as stereo float at 44.1 kHz."""
    r=subprocess.run(['ffmpeg','-v','error','-i',path,'-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True)
    if r.returncode: raise RuntimeError(r.stderr.decode()[:300])
    return np.frombuffer(r.stdout,np.float32).reshape(-1,2).astype(np.float64)
def onset(x,db=-34):
    m=np.abs(x).max(1); p=m.max(); i=np.argmax(m>p*10**(db/20)); return i
HERE=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(HERE,'..','..','public','sounds')
if len(sys.argv)!=2: sys.exit(__doc__)
CLONES=sys.argv[1]; S=tempfile.mkdtemp()+'/'
def fetch(f):
    """`f` is a path in a library with `__` for `/` and `_` for a space in folder names."""
    if not os.path.exists(S+f):
        for repo in ('VCSL','VSCO-2-CE'):
            git=['git','-C',os.path.join(CLONES,repo+'.git')]
            for path in subprocess.run(git+['ls-tree','-r','--name-only','HEAD'],capture_output=True,text=True,check=True).stdout.splitlines():
                if path.replace('/','__').replace(' ','_')==f:
                    open(S+f,'wb').write(subprocess.run(git+['show','HEAD:'+path],capture_output=True,check=True).stdout); return
        sys.exit('no such note: '+f)
CH='Idiophones__Struck_Idiophones__Hand_Chimes__sus_%s_r01_main.wav'
TG='Idiophones__Struck_Idiophones__Tubular_Glockenspiel__%s_medium1.wav'
TS='Brass__Trumpet__stac__Sum_SHTrumpet_stac_%s_v3_rr1.wav'
TV='Brass__Trumpet__susvib__Sum_SHTrumpet_susvib_%s_v2_rr1.wav'
HS='Brass__F_Horn__stac__MOHorn_stac_%s_v3_rr1.wav'
HL='Brass__F_Horn__sus__MOHorn_sus_%s_1.wav'
BS='Brass__Tenor_Trombone__stac__tenortbn_stac_%s_v3_rr1.wav'
BL='Brass__Tenor_Trombone__sus__tenortbn_sus_%s_v3_1.wav'
CL='Woodwinds__Clarinet__susLong__DCClar_susLong_%s_v2_rr1_sum.wav'
FL='Woodwinds__Flute__susvib__LDFlute_susvib_%s_v1_1.wav'
cache={}
def raw(f):
    if f not in cache:
        fetch(f); x=load(S+f); x=signal.sosfilt(signal.butter(2,35,'hp',fs=SR,output='sos'),x,axis=0)
        cache[f]=x[max(0,onset(x,-30)-40):]
    return cache[f]
def note(f,shift=0.0,dur=None,level=-20,skip=0.0,attack=.003,release=.12,pan=0.0,decay=None):
    """One note: moved by `shift` semitones, held for `dur`, set to an RMS level in dB."""
    x=raw(f)[int(skip*SR):]
    if shift:
        r=2**(shift/12); n=int(len(x)/r); t=np.arange(n)*r; i=np.arange(len(x)); x=np.stack([np.interp(t,i,x[:,c]) for c in (0,1)],1) if abs(shift)<.01 else signal.resample_poly(x,1000,int(round(1000*r)),axis=0)
    n=min(len(x),int(((dur or 9)+release)*SR)); x=x[:n].copy()
    a=int(attack*SR); x[:a]*=np.linspace(0,1,a)[:,None]
    q=min(int(release*SR),n); x[-q:]*=(np.cos(np.linspace(0,np.pi,q))[:,None]+1)/2
    if decay: x*=np.exp(-np.arange(n)/SR/decay)[:,None]
    w=int(.05*SR); e=np.sqrt(signal.fftconvolve((x**2).mean(1),np.ones(w)/w,'same').clip(0)).max()
    x*=10**(level/20)/e
    return x*np.array([np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)])*np.sqrt(2)
class Mix:
    def __init__(s,length): s.x=np.zeros((int(length*SR),2))
    def add(s,at,n):
        i=int(at*SR); m=min(len(n),len(s.x)-i); s.x[i:i+m]+=n[:m]; return s
def K(x):
    b1,a1=[1.53512485958697,-2.69169618940638,1.19839281085285],[1,-1.69065929318241,.73248077421585]
    b2,a2=[1,-2,1],[1,-1.99004745483398,.99007225036621]
    y=signal.resample_poly(x,160,147,axis=0); return signal.lfilter(b2,a2,signal.lfilter(b1,a1,y,axis=0),axis=0)
def loud(x):
    """Loudest 400 ms, in LUFS (as BS.1770 momentary); shorter sounds are padded."""
    x=np.vstack([x,np.zeros((int(.4*SR),2))]); y=K(x); w=int(.4*48000); p=np.cumsum(np.vstack([[0,0],y**2]),0); e=(p[w:]-p[:-w]).sum(1)/w; return -.691+10*np.log10(e.max())
# Loudest 400 ms of each, in LUFS: the everyday ones level with the synthesised ones beside
# them, the fanfares above everything.
T={'placed':-23,'removed':-25,'hint':-25,'objective-ticked':-25,'connected':-25,'alarm-bell':-21.5,'jar':-25,'change-applied':-23,'hostile-foiled':-22.5,'level-complete':-18.5,'three-stars':-16.5}
rng=np.random.default_rng(7)
def hall(x,wet=.16,rt=1.1,pre=.014):
    """A small, warm room, the same one for all of them."""
    n=int(rt*1.2*SR); h=rng_noise[:n]*np.exp(-6.9*np.arange(n)/SR/rt)[:,None]
    h=signal.sosfilt(signal.butter(2,[180,5200],'bp',fs=SR,output='sos'),h,axis=0); h/=np.sqrt((h**2).sum(0))
    w=np.stack([signal.fftconvolve(x[:,c],h[:,c])[:len(x)] for c in (0,1)],1); p=int(pre*SR); w=np.vstack([np.zeros((p,2)),w])[:len(x)]
    return x+wet*w*2.2
rng_noise=rng.standard_normal((4*SR,2))
def done(name,m,fade,wet=.16,rt=1.1):
    x=hall(m.x,wet,rt); q=int(fade*SR); x[-q:]*=((np.cos(np.linspace(0,np.pi,q))+1)/2)[:,None]
    x[:44]*=np.linspace(0,1,44)[:,None]; x/=np.abs(x).max()/.89
    x*=10**((T[name]-loud(x))/20)
    subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','libmp3lame','-q:a','3',
        '-metadata',f'title={name}','-metadata','artist=Cloudlings',
        '-metadata','comment=Played on samples by Versilian Studios (VCSL, VSCO 2 CE), CC0',
        os.path.join(OUT,name+'.mp3')],input=x.astype(np.float32).tobytes(),check=True)
SH='Idiophones__Struck_Idiophones__Mark_Trees__Legacy__windchimes_%s.wav'
# Real pitches are an octave above the file names. Hand chimes: A#4 file = Bb5 is absent, so A4 (A5) up one.
def chime(p,**k):
    f,s={'Bb4':('A#3',0),'D5':('D4',0),'F5':('F#4',-1),'Bb5':('A4',1),'C6':('C5',0),'D6':('D5',0),'F6':('F#5',-1),'Bb6':('A#5',0)}[p]
    return note(CH%f,s,**k)
def tube(p,**k):
    f,s={'Bb6':('B0',-1.06),'C7':('C1',0),'D7':('D1',-.15),'F7':('F#1',-1.2)}[p]
    return note(TG%f,s,**k)

# placed: wind chimes, rising
m=Mix(1.5)
for i,(p,pan) in enumerate([('Bb5',-.35),('D6',-.1),('F6',.15),('Bb6',.35)]): m.add(.012+.075*i,chime(p,level=-20+i*.6,decay=.42,pan=pan))
m.add(.30,tube('D7',level=-31,decay=.4,pan=.2)); m.add(0,note(SH%'fastAsc1',level=-35,skip=.12,dur=.7,attack=.05,release=.6))
done('placed',m,.5)
# removed: the same chimes, falling, and further off
m=Mix(1.5)
for i,(p,pan) in enumerate([('Bb6',.35),('F6',.15),('D6',-.1),('Bb5',-.35)]): m.add(.012+.095*i,chime(p,level=-21-i*.5,decay=.36,pan=pan))
m.add(.40,chime('F5',level=-25,decay=.4,pan=-.4))
done('removed',m,.5,wet=.22)
# hint: a notification, two small chimes
m=Mix(.9); m.add(.01,chime('F6',level=-22,decay=.22,pan=-.15)); m.add(.115,chime('D6',level=-21,decay=.3,pan=.15)); done('hint',m,.35)
# objective-ticked: one bright tube, with a triangle behind it
m=Mix(1.0); m.add(.005,tube('Bb6',level=-20,decay=.3)); m.add(.075,tube('F7',level=-23,decay=.28,pan=.25)); m.add(.075,note('Idiophones__Struck_Idiophones__Triangles__Triangle1_Hit_v1_rr1_Mid.wav',level=-36,dur=.7,decay=.3,pan=-.2)); done('objective-ticked',m,.4)
# connected: a server joins, low and soft
m=Mix(1.1); m.add(.01,chime('Bb4',level=-20,decay=.32,pan=-.2)); m.add(.13,chime('F5',level=-20,decay=.42,pan=.2)); done('connected',m,.45)
# alarm-bell: the weather station's hand bell, shaken
m=Mix(1.35)
for i in range(6): m.add(.01+.125*i,note('Idiophones__Struck_Idiophones__Hand_Bells,_Nepalese__HB_%d.wav'%(1),1.15 if i%2==0 else .2,dur=.55,level=-20-(i%2)*2.5,decay=.28,pan=.12*(-1)**i))
done('alarm-bell',m,.45,wet=.12)
# jar: brass touches glass, and the glass rings
GR='Idiophones__Friction_Idiophones__Wine_Glasses__Releases__Fast__glass%s_Fast_1_Decay.wav'
m=Mix(1.7); m.add(.005,note('Idiophones__Struck_Idiophones__Finger_Cymbals__Fing_Cymb.wav',level=-27,dur=.5,decay=.16)); m.add(.005,tube('Bb6',level=-27,decay=.12))
m.add(.012,note(GR%'3_A#4',-.57,level=-21,attack=.008,pan=-.25,decay=.7)); m.add(.03,note(GR%'4_D5',-.1,level=-23,attack=.012,pan=.25,decay=.7)); done('jar',m,.7,wet=.22)
# change-applied: warm clarinet, two steps up, a flute on the last
m=Mix(1.75)
m.add(.0,note(CL%'D3',-.03,dur=.13,level=-23,skip=.10,attack=.02,release=.07,pan=-.1))
m.add(.14,note(CL%'F3',-.06,dur=.14,level=-22,skip=.10,attack=.02,release=.08,pan=-.1))
m.add(.29,note(CL%'A#3',-.03,dur=.75,level=-20.5,skip=.12,attack=.025,release=.5,pan=-.1,decay=1.1))
m.add(.31,note(FL%'A4',1,dur=.7,level=-29,skip=.05,attack=.06,release=.5,pan=.3,decay=1.1))
m.add(.31,note(CL%'D3',-.03,dur=.7,level=-28,skip=.12,attack=.05,release=.5,pan=-.35,decay=1.1))
done('change-applied',m,.45,wet=.2)
# Brass. A held note is the short one's tongue, then the long one's body.
def tp(p,dur=None,level=-20,pan=.1):
    st={'D4':('C3',1.86),'F4':('F3',0) ,'A4':('A#3',-1),'Bb4':('A#3',0),'C5':('D4',-2),'D5':('D4',0),'F5':('F4',0),'Bb5':('A4',1)}[p]
    sv={'D4':('F3',-3.1),'F4':('F3',-.1),'A4':('A#3',-1),'Bb4':('A#3',0),'C5':('D4',-2),'D5':('D4',.05),'F5':('F4',0),'Bb5':('A4',1)}[p]
    a=note(TS%st[0],st[1],level=level,pan=pan,dur=.2 if dur else None,release=.1)
    if not dur: return a
    b=note(TV%sv[0],sv[1],level=level,dur=dur,skip=.12,attack=.05,release=.35,pan=pan); n=max(len(a),len(b)); o=np.zeros((n,2)); o[:len(a)]+=a*.75; o[:len(b)]+=b; return o
def hn(p,dur=None,level=-23,pan=-.4):
    st={'F3':('F2',0),'A3':('A2',0),'Bb3':('A2',1),'C4':('C3',0),'D4':('C3',2)}[p]
    sv={'F3':('F2_v3',.06),'A3':('A2_v3',.04),'Bb3':('A2_v3',1.04),'C4':('C3_v3',.02),'D4':('C3_v3',2)}[p]
    if not dur: return note(HS%st[0],st[1],level=level,pan=pan)
    return note(HL%sv[0],sv[1],level=level,dur=dur,skip=.15,attack=.03,release=.4,pan=pan)
def tb(p,dur=None,level=-23,pan=.4):
    st={'Bb2':('A#1',0),'F3':('F2',.0),'F2':('F1',0),'Bb3':('A#2',0),'D4':('D3',0)}[p]
    if not dur: return note(BS%st[0],st[1],level=level,pan=pan)
    sv={'Bb2':('A#1',0),'F2':('F1',0),'F3':('F2',0),'D4':('C3',2),'Bb3':('C3',-2)}[p]
    return note(BL%sv[0],sv[1],level=level,dur=dur,skip=.12,attack=.03,release=.4,pan=pan)
T1='Percussion__Timpani__Timpani2_Hit_v3_rr1_Sum.wav'
# hostile-foiled: horn and trombone, two short notes: got him
m=Mix(1.0)
m.add(.005,hn('F3',level=-22)); m.add(.005,tb('F3',level=-26))
m.add(.155,hn('D4',level=-21)); m.add(.155,hn('Bb3',level=-23,pan=-.2)); m.add(.155,tb('Bb2',level=-23)); m.add(.155,tp('F4',level=-24)); done('hostile-foiled',m,.35)
# level-complete: a trumpet call, home
m=Mix(2.5)
for t,p in ((.005,'F4'),(.155,'Bb4'),(.305,'D5')): m.add(t,tp(p,level=-20))
m.add(.155,hn('D4',level=-26)); m.add(.305,hn('Bb3',level=-26))
m.add(.47,tp('F5',1.0,level=-18.5)); m.add(.47,tp('D5',1.0,level=-23,pan=-.15)); m.add(.47,hn('D4',1.0,-23)); m.add(.47,hn('Bb3',1.0,-24,-.2)); m.add(.47,tb('Bb2',1.0,-23)); m.add(.47,tb('F3',1.0,-25,.25))
m.add(.47,note(T1,-.75,level=-24,dur=.9,release=.4)); done('level-complete',m,.6,wet=.2,rt=1.4)
# three-stars: the whole brass, with timpani and cymbals
m=Mix(5.0); q=.15
for i in range(3): m.add(.005+q*i,tp('F4',level=-21)); m.add(.005+q*i,tp('D4',level=-25,pan=-.15)); m.add(.005+q*i,hn('Bb3',level=-26))
def chord(t,d,top,mid,h1,h2,b1,b2,l=0):
    m.add(t,tp(top,d,-18.5+l)); m.add(t,tp(mid,d,-22+l,-.15)); m.add(t,hn(h1,d,-23+l)); m.add(t,hn(h2,d,-24+l,-.2)); m.add(t,tb(b1,d,-22+l)); m.add(t,tb(b2,d,-24+l,.25))
chord(.455,.40,'Bb4','F4','D4','Bb3','Bb2','F3'); m.add(.455,note(T1,-.75,level=-25,dur=.5,release=.3))
for t,a,b,h in ((.905,'C5','A4','C4'),(1.055,'D5','Bb4','D4')): m.add(t,tp(a,level=-20)); m.add(t,tp(b,level=-23,pan=-.15)); m.add(t,hn(h,level=-24)); m.add(t,tb('F3',level=-25))
chord(1.205,.45,'F5','D5','D4','Bb3','Bb2','F3'); m.add(1.205,note(T1,-.75,level=-24,dur=.5,release=.3))
for t,a,b,h in ((1.755,'D5','Bb4','Bb3'),(1.905,'F5','D5','D4')): m.add(t,tp(a,level=-19.5)); m.add(t,tp(b,level=-23,pan=-.15)); m.add(t,hn(h,level=-24)); m.add(t,tb('F3',level=-25))
CY='VSCO_1_Percussion__varMetal__Cymbals__susp__susp_hit_softmall_roll2_cresc.wav'; c=raw(CY); top=int(np.argmax(signal.lfilter([.0005],[1,-.9995],np.abs(c).max(1))))/SR
m.add(1.205,note(CY,level=-27,skip=max(0,top-.87),dur=.85,attack=.5,release=.05))
m.add(1.455,note('Percussion__Timpani__Rolls__Timpani2_Roll_v5_rr1_Sum.wav',-1.65,level=-25,skip=1.0,dur=.58,attack=.4,release=.06))
chord(2.075,1.55,'Bb5','F5','D4','Bb3','Bb2','F3',1.5); m.add(2.075,tp('D5',1.55,-21,.35)); m.add(2.075,note(T1,-.75,level=-20,dur=1.4,release=.6))
m.add(2.02,note('VSCO_1_Percussion__varMetal__Cymbals__clash__crash_hit_ff_loose.wav',level=-25,dur=1.8,release=.9,decay=1.0)); done('three-stars',m,1.0,wet=.24,rt=1.7)
