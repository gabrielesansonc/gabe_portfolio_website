"""Render the intro's original stereo sound with numpy, scipy and ffmpeg.
Run python3 desk3d/score.py from the repository root.
"""
from subprocess import run

import numpy as np
from scipy.signal import butter, sosfilt

rate = 44100
rng = np.random.default_rng(16)
mix = np.zeros((int(rate*8.8), 2))
tau = 2*np.pi


def time(seconds):
    return np.arange(int(rate*seconds))/rate


def add(start, samples, pan=0):
    i = int(start*rate)
    target = mix[i:i+len(samples)]
    target += samples[:len(target), None] * np.sqrt([1-pan, 1+pan])


def hiss(t, lo, hi):
    sos = butter(2, (lo, hi), fs=rate, btype='bandpass', output='sos')
    signal = sosfilt(sos, rng.normal(size=len(t)))
    return signal/np.std(signal)


def chime(start, hz, volume, length, attack, pan):
    t = time(length)
    harmonics = np.sin(tau*hz*t)+.26*np.sin(tau*2.003*hz*t)+.12*np.sin(tau*3.01*hz*t)
    add(start, harmonics*volume*(1-np.exp(-t/attack))*np.exp(-4*t/length), pan)


# Ceramic lid and a quiet low chord.
for hz in [740, 1046, 1720, 2900]:
    chime(1.33, hz, .024, .29, .001, .36)
for hz in [110, 164.81, 246.94]:
    chime(.08, hz, .042, 4, .24, -.25)
# A falling stream excites the air column, whose resonance rises as it fills.
t = time(2.62)
u = t/t[-1]
envelope = np.minimum(1, np.minimum(t/.12, (t[-1]-t)/.22))
f = 390+635*u**1.65
phase = tau*np.cumsum(f)/rate
for side in [-1, 1]:
    noise = .014*hiss(t, 900, 7300) + .009*hiss(t, 350, 950)
    resonance = .039*hiss(t, 25, 110)*np.sin(phase)
    add(1.73, (noise+resonance)*envelope, side*.63)
# Damped, upwards-chirping bubbles and two final drops.
for start in [*rng.uniform(1.74,4.22,460),4.235,4.31]:
    t = time(.095)
    hz = rng.uniform(540, 2400) if start<4.22 else 670
    level = rng.uniform(.018,.105) if start<4.22 else .13
    amp = np.exp(-t*hz*.092)*(1-np.exp(-t*1900))
    add(start,level*amp*np.sin(tau*hz*t*(1+2.9*t)), rng.uniform(-.28,.28))
# Suspended notes resolve into a wider chord as the camera leaves the cup.
for i, hz in enumerate([329.63,493.88,587.33,739.99,987.77]):
    chime(4.5+i*.32, hz, .043, 2.65, .018, (i-2)*.28)
for i,hz in enumerate([73.42,146.83,220,293.66,369.99,440,554.37]):
    chime(6.52+i*.077, hz, .081 if i<3 else .032, 2.2, .13, (-1)**i*.5)
t = time(2.34)
add(5.62, .017*hiss(t, 120, 1600)*np.sin(np.pi*t/2.34)**3)
# Short room reflections with a stereo delay.
for delay, gain in [(.023,.13),(.041,.09),(.067,.06),(.103,.04)]:
    offset=int(delay*rate)
    mix[offset:] += mix[:-offset, ::-1]*gain
mix[-22050:] *= np.linspace(1,0,22050)[:,None]
mix *= .79/np.max(np.abs(mix))
run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(rate),'-ac','2','-i','-',
     '-b:a','128k','public/desk/coffee.mp3'],input=mix.astype('<f4').tobytes(), check=True)
