# An original, calm piano piece, synthesized from scratch (no samples, no downloads): D major, ~66 bpm,
# gentle left-hand arpeggios and a sparse right-hand melody, with a soft room reverb.
# Usage: python3 piano.py SECONDS out.wav
import sys, numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
from scipy.io import wavfile

SR = 44100
LEN = float(sys.argv[1]); OUT = sys.argv[2]
rng = np.random.default_rng(7)
BPM = 66; BEAT = 60 / BPM; BAR = 4 * BEAT
N = int((LEN + 6) * SR)
L = np.zeros(N); R = np.zeros(N)

def midi_f(m): return 440 * 2 ** ((m - 69) / 12)

def note(t, m, vel, dur):
    """One piano-like note: inharmonic partials, two slightly detuned strings, per-partial decay, soft hammer."""
    f = midi_f(m)
    ring = min(dur + 0.35, 7.5)
    n = int(ring * SR); tt = np.arange(n) / SR
    B = 0.00035
    tau = np.clip(2.8 * (261.6 / f) ** 0.55, 0.6, 6.0)
    sig = np.zeros(n)
    bright = 0.55 + 0.6 * vel
    for k in range(1, 11):
        fk = k * f * np.sqrt(1 + B * k * k)
        if fk > 9000: break
        amp = (1 / k ** (1.55 - 0.45 * vel)) * (1 if k == 1 else bright)
        tk = tau / (1 + 0.42 * (k - 1))
        env = np.exp(-tt / tk)
        det = 1 + 0.00045 * (1 if k % 2 else -1)
        ph = rng.uniform(0, 2 * np.pi)
        sig += amp * env * 0.5 * (np.sin(2 * np.pi * fk * tt + ph) + np.sin(2 * np.pi * fk * det * tt + ph * 0.7))
    # attack and damper release
    a = int(0.004 * SR); sig[:a] *= np.linspace(0, 1, a)
    rel_at = int(dur * SR)
    if rel_at < n:
        r = np.ones(n); m_ = n - rel_at; r[rel_at:] = np.exp(-np.arange(m_) / (0.18 * SR)); sig *= r
    # tiny hammer thump
    h = int(0.012 * SR); sig[:h] += rng.normal(0, 0.02 * vel, h) * np.exp(-np.arange(h) / (0.002 * SR))
    sig *= 0.22 * (0.35 + vel)
    # place, with a little stereo spread by pitch (low left, high right)
    i0 = int((t + rng.normal(0, 0.006)) * SR)
    if i0 < 0 or i0 >= N: return
    i1 = min(N, i0 + n); seg = sig[: i1 - i0]
    pan = np.clip((m - 60) / 40, -0.6, 0.6)
    L[i0:i1] += seg * np.sqrt(0.5 * (1 - pan)); R[i0:i1] += seg * np.sqrt(0.5 * (1 + pan))

# chords: (bass midi, chord tones for arpeggio, melody pool)
D, Bm, G, A, Em, Fs = 50, 47, 43, 45, 52, 42
PROG = [
    (D, [57, 62, 64, 66], [66, 69, 71, 74, 76]),        # Dadd9
    (Bm, [54, 59, 61, 62], [66, 69, 71, 73, 74]),       # Bm(add9)
    (G, [55, 59, 62, 66], [66, 67, 71, 74, 78]),        # Gmaj7
    (A, [57, 61, 62, 64], [64, 66, 69, 73, 76]),        # A(sus4→3)
    (Fs, [57, 61, 62, 66], [66, 69, 73, 74]),           # D/F#-ish
    (G, [55, 59, 62, 64], [67, 71, 74, 76]),            # G6
    (Em, [55, 59, 62, 66], [66, 67, 71, 74]),           # Em9
    (A, [57, 61, 64, 67], [64, 69, 73, 76]),            # A7
]
bars = int(np.ceil(LEN / BAR))
mel_prev = 69
for b in range(bars):
    t0 = b * BAR
    bass, tones, pool = PROG[b % len(PROG)]
    section = 'intro' if b < 2 else ('outro' if b >= bars - 2 else ('high' if (b // 8) % 2 == 1 else 'main'))
    # left hand: bass + flowing 8th-note arpeggio
    note(t0, bass - 12 if b % 2 == 0 else bass, 0.42, BAR * 0.98)
    pattern = [0, 1, 2, 3, 2, 1, 2, 3] if b % 2 == 0 else [0, 2, 1, 3, 2, 3, 1, 2]
    for i, k in enumerate(pattern):
        if section == 'outro' and i >= 4 and b == bars - 1: break
        note(t0 + i * BEAT / 2, tones[k] - (12 if i == 0 else 0) + 0, 0.22 + 0.06 * (i % 2 == 0) + rng.uniform(-.03, .03), BAR - i * BEAT / 2)
    # right hand: sparse, singing melody on chord tones
    if section in ('main', 'high'):
        lift = 12 if section == 'high' else 0
        slots = [(0, 1.5), (1.5, 0.5), (2, 2)] if b % 4 != 3 else [(0, 3), (3, 1)]
        for (pos, ln) in slots:
            if rng.random() < 0.18 and pos > 0: continue
            cands = sorted(pool, key=lambda x: abs(x - mel_prev) + rng.uniform(0, 3))
            m = cands[0] if rng.random() < 0.6 else cands[min(1, len(cands) - 1)]
            mel_prev = m
            note(t0 + pos * BEAT, m + lift, 0.5 + rng.uniform(-.06, .06), ln * BEAT * 1.1)
            if section == 'high' and pos == 0: note(t0 + pos * BEAT, m + lift - 12, 0.28, ln * BEAT)
# final chord, left to ring
tend = bars * BAR
for m, v in [(38, .45), (50, .35), (57, .3), (62, .3), (64, .28), (66, .3), (69, .32)]:
    note(tend + 0.02 * (m % 5), m, v, 6.0)

# soft room: decaying, slightly darkened noise, different per ear
ir_n = int(2.6 * SR); tt = np.arange(ir_n) / SR
sos = butter(2, 4500, 'low', fs=SR, output='sos')
def ir():
    x = rng.normal(0, 1, ir_n) * np.exp(-tt / 0.55); x = sosfilt(sos, x); x[: int(0.012 * SR)] = 0; return x / np.abs(x).sum() * 6
wetL = fftconvolve(L, ir())[:N]; wetR = fftconvolve(R, ir())[:N]
outL = 0.78 * L + 0.32 * wetL; outR = 0.78 * R + 0.32 * wetR
# warm it slightly, fit to length with gentle fades
sos2 = butter(1, 7000, 'low', fs=SR, output='sos')
outL = sosfilt(sos2, outL); outR = sosfilt(sos2, outR)
total = int(LEN * SR); outL = outL[:total]; outR = outR[:total]
fi = int(1.5 * SR); fo = int(4.0 * SR)
for o in (outL, outR):
    o[:fi] *= np.linspace(0, 1, fi); o[-fo:] *= np.linspace(1, 0, fo) ** 1.5
st = np.stack([outL, outR], 1)
st = st / (np.abs(st).max() + 1e-9) * 0.6     # peak about -4.4 dB: background, not loud
wavfile.write(OUT, SR, (st * 32767).astype(np.int16))
print('wrote', OUT, round(total / SR, 1), 's')
