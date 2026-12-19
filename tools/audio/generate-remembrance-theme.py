#!/usr/bin/env python3
"""Turning of the Age — original Veldryn recap score. No external samples.
Usage: python3 tools/audio/generate-remembrance-theme.py OUTPUT.mp3
Requires numpy and ffmpeg. 32 bars, 100 BPM, stereo 32 kHz, loopable.
"""
import argparse
import math
import subprocess
import numpy as np

SR = 32000
BPM = 100
BEAT = 60 / BPM
BARS = 32
N = round(BARS * 4 * BEAT * SR)
TAU = 2 * math.pi

# D major / B minor. Open fifths, suspended colours, then a hopeful resolution.
CHORDS = [(50,57,62,66,69),(47,54,59,62,66),(43,50,55,59,62),(45,52,57,62,64),
          (50,57,62,66,69),(47,54,59,62,66),(43,50,55,59,62),(45,52,57,61,64),
          (47,54,59,62,66),(43,50,55,59,62),(50,57,62,66,69),(45,52,57,61,64),
          (47,54,59,62,66),(43,50,55,59,62),(52,59,64,67,71),(45,52,57,62,64),
          (50,57,62,66,69),(45,52,57,61,64),(47,54,59,62,66),(43,50,55,59,62),
          (50,57,62,66,69),(45,52,57,61,64),(43,50,55,59,62),(45,52,57,62,64),
          (47,54,59,62,66),(43,50,55,59,62),(50,57,62,66,69),(45,52,57,61,64),
          (43,50,55,59,62),(47,54,59,62,66),(52,59,64,67,71),(45,52,57,61,64)]
# Original melody, in beats (onset, pitch, duration); each row one bar.
MELODY = [
 [(0,74,1.4),(2,78,.8),(3,81,.8)],[(0,78,1.5),(2,76,.8),(3,74,.8)],
 [(0,71,1.4),(2,74,.8),(3,79,.8)],[(0,76,1.6),(2,73,1.7)],
 [(0,74,.8),(1,78,.8),(2,81,1.7)],[(0,83,1.5),(2,81,.8),(3,78,.8)],
 [(0,79,1.4),(2,78,.8),(3,74,.8)],[(0,76,1.3),(2,73,.8),(3,69,.8)],
 [(0,71,1.8),(2.5,74,1.2)],[(0,79,1.5),(2,78,.8),(3,76,.8)],
 [(0,78,1.8),(2,81,1.7)],[(0,76,1.5),(2,73,1.5)],
 [(0,74,.8),(1,78,.8),(2,83,1.8)],[(0,81,1.2),(1.5,79,1.2),(3,74,.8)],
 [(0,76,1.5),(2,79,.8),(3,83,.8)],[(0,81,1.6),(2,76,1.6)],
 [(0,86,1.4),(2,81,.8),(3,78,.8)],[(0,85,1.4),(2,81,1.4)],
 [(0,83,.8),(1,81,.8),(2,78,1.6)],[(0,79,1.6),(2,74,1.6)],
 [(0,74,.8),(1,78,.8),(2,81,.8),(3,86,.8)],[(0,85,1.6),(2,81,1.4)],
 [(0,83,1.5),(2,79,.8),(3,78,.8)],[(0,76,1.5),(2,73,.8),(3,69,.8)],
 [(0,74,1.8),(2,78,1.7)],[(0,79,1.4),(2,74,1.6)],
 [(0,78,1.4),(2,81,1.6)],[(0,76,1.4),(2,73,1.6)],
 [(0,71,1.6),(2,74,1.5)],[(0,78,1.8),(2,74,1.6)],
 [(0,76,1.6),(2,79,1.6)],[(0,76,1.3),(2,73,1.5)] ]

def voice(midi, seconds, kind):
    t = np.arange(round(seconds * SR)) / SR
    f = 440 * 2 ** ((midi - 69) / 12)
    p = TAU * f * t
    if kind == 'strings':
        x = .55*np.sin(p + .13*np.sin(TAU*4.8*t)) + .23*np.sin(p*1.003) + .13*np.sin(2*p) + .06*np.sin(3*p)
        env = np.minimum(t/.38, 1)*np.minimum((seconds-t)/.55,1)
    elif kind == 'harp':
        x = np.sin(p)+.32*np.sin(2.001*p)*np.exp(-3*t)+.13*np.sin(3.008*p)*np.exp(-7*t)
        env = (1-np.exp(-t*250))*np.exp(-2.8*t)*np.minimum((seconds-t)/.14,1)
    elif kind == 'bell':
        x = np.sin(p)+.26*np.sin(2.01*p)*np.exp(-4*t)+.10*np.sin(3.98*p)*np.exp(-8*t)
        env = (1-np.exp(-t*160))*np.exp(-1.9*t)*np.minimum((seconds-t)/.18,1)
    elif kind == 'lead':
        x = np.sin(p + .25*np.sin(TAU*5*t)) + .21*np.sin(2*p) + .06*np.sin(3*p)
        env = np.minimum(t/.085,1)*np.minimum((seconds-t)/.23,1)*(.78+.22*np.exp(-1.5*t))
    elif kind == 'bass':
        x = np.sin(p)+.22*np.sin(2*p)+.09*np.sin(3*p)
        env = np.minimum(t/.035,1)*np.minimum((seconds-t)/.15,1)*np.exp(-1.2*t)
    else:
        x = np.sin(TAU*(48*t+5*(1-np.exp(-16*t))))
        env = np.minimum(t/.007,1)*np.exp(-11*t)*np.minimum((seconds-t)/.04,1)
    return x*env

def render():
    out = np.zeros((N,2),dtype=np.float64)
    def add(beat,midi,seconds,kind,gain,pan=0):
        x = voice(midi,seconds,kind)*gain
        i = (round(beat*BEAT*SR)+np.arange(len(x)))%N
        out[i,0] += x*math.sqrt((1-pan)/2)
        out[i,1] += x*math.sqrt((1+pan)/2)
    for b,chord in enumerate(CHORDS):
        start = b*4
        rise = .65 if b<8 else .82 if b<16 else 1 if b<24 else .65
        for k,note in enumerate(chord[1:]):
            add(start,note,2.95,'strings',.049*rise,(-.63,-.23,.23,.63)[k])
        for q in (0,2):
            add(start+q,chord[0]-12+(7 if q==2 and b%2 else 0),1.2,'bass',.15*rise)
        for q,k in enumerate((1,2,3,2,4,3,2,3)):
            add(start+q*.5,chord[k]+12,.92,'harp',(.073 if q%2==0 else .045)*rise,-.38 if q%2==0 else .38)
        for at,note,d in MELODY[b]:
            add(start+at,note-12,d*BEAT+.26,'lead',.112*rise,.04)
            if b<8 or 16<=b<24:
                add(start+at,note,d*BEAT+.43,'bell',.047*rise,-.2)
        if 8<=b<28:
            add(start,36,.37,'drum',.105*rise)
            add(start+2.5,36,.30,'drum',.066*rise)
    # Circular ambience keeps the phrase and release tails continuous at loop.
    dry=out.copy()
    for delay,gain in ((.119,.12),(.237,.09),(.371,.065),(.541,.038)):
        out += np.roll(dry[:,::-1],round(delay*SR),axis=0)*gain
    out -= np.mean(out,axis=0)
    out = np.tanh(out*1.25)
    return (out * (.82 / np.max(np.abs(out)))).astype('<f4')

def main():
    p=argparse.ArgumentParser();p.add_argument('output');args=p.parse_args()
    samples=render()
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(SR),'-ac','2','-i','pipe:0','-c:a','libmp3lame','-b:a','96k','-map_metadata','-1','-id3v2_version','0','-bitexact',args.output],input=samples.tobytes(),check=True)
    print(f'{len(samples)/SR:.3f}s stereo original score; peak {np.max(np.abs(samples)):.3f}')

if __name__=='__main__':
    main()
