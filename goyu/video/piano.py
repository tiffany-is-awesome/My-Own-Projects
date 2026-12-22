# A light, cheerful piano piece, synthesized from scratch (no samples, no downloads).
# G major, 104 bpm: a bouncy left hand (bass + light chord taps) and a singable right-hand tune that comes back
# with small changes. Dry sound: clean single-string tone, short notes, only a touch of room.
# Usage: python3 piano.py SECONDS out.wav
import sys, numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
from scipy.io import wavfile

SR = 44100
LEN = float(sys.argv[1]); OUT = sys.argv[2]
rng = np.random.default_rng(11)
BPM = 104; BEAT = 60 / BPM; BAR = 4 * BEAT
N = int((LEN + 4) * SR)
L = np.zeros(N); R = np.zeros(N)
CACHE = {}

def tone(m, vel, dur):
    """A clean, bright piano-like tone: harmonic partials (barely stretched), each fading faster than the last,
    a quick damper at the end of the note. One string, so no beating or wobble."""
    key = (m, round(vel, 2), round(dur, 2))
    if key in CACHE: return CACHE[key]
    f = 440 * 2 ** ((m - 69) / 12)
    ring = dur + 0.12
    n = int(ring * SR); t = np.arange(n) / SR
    tau = np.clip(1.6 * (261.6 / f) ** 0.6, 0.35, 3.0)
    sig = np.zeros(n)
    for k in range(1, 9):
        fk = k * f * (1 + 0.00012 * k * k)
        if fk > 10000: break
        amp = 1 / k ** (1.9 - 0.7 * vel)
        sig += amp * np.exp(-t / (tau / (1 + 0.6 * (k - 1)))) * np.sin(2 * np.pi * fk * t)
    a = int(0.003 * SR); sig[:a] *= np.linspace(0, 1, a)
    off = int(dur * SR)
    if off < n: sig[off:] *= np.exp(-np.arange(n - off) / (0.035 * SR))   # damper: clean stop, no smear
    sig *= 0.2 * (0.3 + vel)
    CACHE[key] = sig
    return sig

def note(t, m, vel, dur):
    sig = tone(m, vel, dur)
    i0 = int((t + rng.normal(0, 0.004)) * SR)
    if i0 < 0 or i0 >= N: return
    i1 = min(N, i0 + len(sig)); seg = sig[: i1 - i0]
    pan = np.clip((m - 62) / 36, -0.45, 0.45)
    L[i0:i1] += seg * np.sqrt(0.5 * (1 - pan)); R[i0:i1] += seg * np.sqrt(0.5 * (1 + pan))

# G major. Chords as (bass, chord tones for the taps)
G, D, Em, C, Am = (43, [59, 62, 67]), (38, [57, 62, 66]), (40, [59, 64, 67]), (36, [60, 64, 67]), (45, [60, 64, 69])
VERSE = [G, D, Em, C, G, D, C, D]
BRIDGE = [C, G, Am, D, C, G, Am, D]

# the tune: (beat, length in beats, midi) per bar, written for each chord of the verse; it returns with small changes
TUNE = [
    [(0, .5, 71), (.5, .5, 74), (1, 1, 79), (2, .5, 78), (2.5, .5, 76), (3, 1, 74)],   # G
    [(0, .5, 74), (.5, .5, 76), (1, 1, 78), (2, 1.5, 74), (3.5, .5, 72)],             # D
    [(0, .5, 71), (.5, .5, 74), (1, 1, 76), (2, .5, 79), (2.5, .5, 78), (3, 1, 76)],   # Em
    [(0, 1, 76), (1, .5, 74), (1.5, .5, 72), (2, 2, 72)],                             # C
    [(0, .5, 71), (.5, .5, 74), (1, 1, 79), (2, .5, 81), (2.5, .5, 79), (3, 1, 78)],   # G
    [(0, .5, 78), (.5, .5, 76), (1, 1, 74), (2, .5, 76), (2.5, .5, 78), (3, 1, 81)],   # D
    [(0, .5, 79), (.5, .5, 76), (1, 1, 72), (2, .5, 74), (2.5, .5, 76), (3, 1, 74)],   # C
    [(0, 1.5, 74), (1.5, .5, 76), (2, .5, 78), (2.5, .5, 81), (3, 1, 79)],             # D → G
]
BRIDGE_TUNE = [
    [(0, 1, 76), (1, .5, 79), (1.5, .5, 76), (2, 2, 72)],
    [(0, 1, 74), (1, .5, 79), (1.5, .5, 74), (2, 2, 71)],
    [(0, 1, 72), (1, .5, 76), (1.5, .5, 81), (2, 2, 79)],
    [(0, .5, 78), (.5, .5, 79), (1, .5, 81), (1.5, .5, 78), (2, 2, 74)],
]

SCALE = {7, 9, 11, 0, 2, 4, 6}   # G major
def third_below(m):
    steps, x = 0, m
    while steps < 2:
        x -= 1
        if x % 12 in SCALE: steps += 1
    return x

bars = int(np.ceil(LEN / BAR))
for b in range(bars):
    t0 = b * BAR
    block = (b // 8) % 4           # 0 intro-ish verse, 1 verse, 2 bridge, 3 verse up an octave sparkle
    if b < 4: block = -1           # opening: left hand only
    prog = BRIDGE if block == 2 else VERSE
    bass, taps = prog[b % 8]
    last = b >= bars - 2
    # left hand: bass on 1 and 3 (octave below on 3), light chord taps on the off-beats → bouncy
    note(t0, bass, 0.5, BEAT * 0.9)
    note(t0 + 2 * BEAT, bass + 7 if b % 2 else bass + 12, 0.42, BEAT * 0.9)
    for off in (1, 1.5, 3, 3.5) if not last else (1, 3):
        for k, m in enumerate(taps):
            note(t0 + off * BEAT + k * 0.006, m, 0.24 + (0.05 if off in (1, 3) else 0), BEAT * 0.32)
    # right hand
    if block in (0, 1, 3) and not last:
        lift = 12 if block == 3 and (b % 8) in (0, 1, 4, 5) else 0
        for (bt, ln, m) in TUNE[b % 8]:
            v = 0.6 + rng.uniform(-.05, .05)
            note(t0 + bt * BEAT, m + lift, v, ln * BEAT * 0.92)
            if block == 1 and bt == 0: note(t0 + bt * BEAT, m - 12, 0.3, ln * BEAT * 0.9)   # a little fuller second time
    elif block == 2 and not last:
        for (bt, ln, m) in BRIDGE_TUNE[b % 4]:
            note(t0 + bt * BEAT, m, 0.55, ln * BEAT * 0.92)
            note(t0 + bt * BEAT, third_below(m), 0.3, ln * BEAT * 0.9)   # thirds under the tune
    elif block == -1 and b >= 2:
        # a little "hello" figure while the intro runs
        for i, m in enumerate([79, 83, 86, 83]):
            note(t0 + (2 + i * 0.5) * BEAT, m, 0.4, BEAT * 0.4)
# a happy ending: G chord, rolled upwards
tend = bars * BAR
for i, m in enumerate([43, 55, 59, 62, 67, 71, 74, 79]):
    note(tend + i * 0.045, m, 0.45, 2.5)

# only a touch of small room (short and quiet), so it sounds near and light, not echo-y
ir_n = int(0.45 * SR); tt = np.arange(ir_n) / SR
sos = butter(2, 5000, 'low', fs=SR, output='sos')
def ir():
    x = rng.normal(0, 1, ir_n) * np.exp(-tt / 0.09); x = sosfilt(sos, x); x[: int(0.008 * SR)] = 0; return x / np.abs(x).sum() * 4
wetL = fftconvolve(L, ir())[:N]; wetR = fftconvolve(R, ir())[:N]
outL = L + 0.07 * wetL; outR = R + 0.07 * wetR
hp = butter(2, 60, 'high', fs=SR, output='sos')    # no boomy low end
outL = sosfilt(hp, outL); outR = sosfilt(hp, outR)
total = int(LEN * SR); outL = outL[:total]; outR = outR[:total]
fi = int(0.4 * SR); fo = int(3.0 * SR)
for o in (outL, outR):
    o[:fi] *= np.linspace(0, 1, fi); o[-fo:] *= np.linspace(1, 0, fo) ** 1.3
st = np.stack([outL, outR], 1)
st = st / (np.abs(st).max() + 1e-9) * 0.62
wavfile.write(OUT, SR, (st * 32767).astype(np.int16))
print('wrote', OUT, round(total / SR, 1), 's')
