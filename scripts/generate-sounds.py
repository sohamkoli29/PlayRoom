# Regenerates the tiny game sounds in apps/web/public/sounds (Milestone 11).
# Usage (PowerShell): python scripts/generate-sounds.py apps/web/public/sounds
import math, wave, struct, random, sys, os
RATE = 16000
out = sys.argv[1]
def tone(freq, dur, vol=0.6, shape="sine", decay=8.0, attack=0.004):
    n = int(RATE*dur); s=[]
    for i in range(n):
        t=i/RATE
        env = min(1, t/attack) * math.exp(-decay*t)
        ph = 2*math.pi*freq*t
        v = math.sin(ph) if shape=="sine" else (0.6*math.sin(ph)+0.25*math.sin(2*ph)+0.15*math.sin(3*ph))
        s.append(v*env*vol)
    return s
def silence(d): return [0.0]*int(RATE*d)
def mix(*parts):
    n=max(len(p) for p in parts); r=[0.0]*n
    for p in parts:
        for i,v in enumerate(p): r[i]+=v
    return r
def seq(notes, gap=0.0, **kw):
    r=[]
    for f,d in notes: r+=tone(f,d,**kw)+silence(gap)
    return r
def click(dur=0.05, vol=0.7):
    random.seed(1); n=int(RATE*dur)
    return [ (random.random()*2-1)*vol*math.exp(-60*i/RATE) for i in range(n)]
def write(name, s):
    peak=max(1e-9,max(abs(v) for v in s)); s=[v/peak*0.85 for v in s]
    with wave.open(os.path.join(out,name),'wb') as w:
        w.setnchannels(1); w.setsampwidth(1); w.setframerate(RATE)
        w.writeframes(bytes(int(128+v*127) for v in s))
write("snap.wav", mix(click(0.04), tone(1400,0.08,decay=40)))
write("placed.wav", seq([(880,0.07),(1320,0.14)], decay=18))
write("join.wav", seq([(523,0.08),(659,0.08),(784,0.16)], decay=12, shape="rich"))
write("streak.wav", seq([(784,0.06),(988,0.06),(1175,0.06),(1568,0.18)], decay=14, shape="rich"))
write("complete.wav", seq([(523,0.12),(659,0.12),(784,0.12),(1047,0.45)], decay=5, shape="rich"))
write("chat.wav", tone(1046,0.12,decay=25)+tone(1318,0.1,decay=30, vol=0.4))
write("player-joined.wav", seq([(660,0.08),(990,0.14)], decay=14))
write("player-left.wav", seq([(660,0.08),(440,0.16)], decay=14))
