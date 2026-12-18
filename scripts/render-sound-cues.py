"""Render the original StudyLamb sound family. No samples or third-party recordings.

Usage: python3 scripts/render-sound-cues.py [preview.mp3] (requires ffmpeg).
"""
import math
from pathlib import Path
import random
import struct
import subprocess
import sys
import tempfile
import wave

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'sounds'
NATIVE = ROOT / 'native-shell' / 'sounds'
RATE = 44100
TAU = math.tau

# start, voice, MIDI note, length, relative gain
SCORE = {
    'opener': (.83, .203, [(0., 'wood', 62, .31, 1.), (.128, 'wood', 69, .38, .82), (.286, 'wood', 71, .44, .78), (.292, 'bed', 50, .46, .16)]),
    'correct': (.36, .171, [(0., 'glass', 81, .32, 1.)]),
    'combo-small': (.64, .198, [(0., 'bubble', 62, .31, .91), (.118, 'bubble', 66, .35, .96), (.263, 'bed', 69, .35, .72), (.265, 'bed', 62, .34, .47)]),
    'combo-big': (.90, .223, [(0., 'bubble', 62, .26, .78), (.085, 'bubble', 66, .33, .86), (.184, 'bubble', 69, .34, .93), (.296, 'bubble', 74, .43, .84), (.308, 'bed', 50, .53, .43), (.316, 'bed', 57, .48, .46), (.339, 'bed', 66, .46, .45)]),
    'streak': (.96, .194, [(0., 'brush', 72, .29, .34), (.045, 'bell', 76, .47, .80), (.125, 'bell', 81, .46, .82), (.247, 'bell', 78, .53, .77), (.364, 'bell', 86, .50, .64), (.39, 'bed', 57, .51, .24)]),
    'quest': (.93, .214, [(0., 'string', 57, .25, .96), (.134, 'string', 62, .25, .90), (.233, 'wood', 66, .22, .56), (.344, 'string', 69, .40, .98), (.358, 'string', 50, .43, .49), (.382, 'glass', 78, .37, .32), (.39, 'brush', 62, .20, .19)]),
}
# A damped woody resonator, rounded bubbles, a warm soft pad, and two distinct struck colors.
VOICES = {
    'wood': (.010, .073, 9.5, [(1., 1., 2.), (2.77, .22, 49.), (4.13, .10, 65.), (.51, .10, 12.)]),
    'glass': (.013, .10, 9.0, [(1., 1., 1.), (2.07, .21, 17.), (2.96, .061, 34.)]),
    'bubble': (.035, .09, 7.2, [(1., 1., .7), (2., .17, 10.), (3., .078, 26.)]),
    'bed': (.105, .13, 2.9, [(1., .73, .35), (.997, .29, .2), (2., .18, 2.), (3., .041, 6.)]),
    'bell': (.017, .17, 6.2, [(1., .83, 1.5), (1.485, .21, 11.), (2.285, .107, 24.), (3.01, .047, 50.)]),
    'string': (.016, .082, 8.2, [(1., .83, .2), (2.006, .36, 9.), (3.014, .20, 16.), (4.025, .093, 31.), (5.04, .052, 42.)]),
}

def smooth(x):
    x = min(1., max(0., x))
    return x*x*(3.-2.*x)


def render(duration, peak_level, notes):
    mix = [0.] * round(duration * RATE)
    for start, voice, midi, length, gain in notes:
        frequency = 440 * 2 ** ((midi - 69) / 12)
        offset = round(start * RATE)
        rng = random.Random(3947 + midi)
        low, lower = 0., 0.
        for n in range(min(round(length * RATE), len(mix)-offset)):
            t = n / RATE
            if voice == 'brush':
                low += .18 * (rng.uniform(-1., 1.) - low)
                lower += .047 * (low - lower)
                fade = smooth(t/.037)*smooth((length-t)/.097)*math.exp(-7*t)
                value = (low-lower)*fade*.57
            else:
                attack, release, decay, modes = VOICES[voice]
                bend = (.08*(1-math.exp(-t/.04))*.04) if voice == 'bubble' else 0.
                phase = TAU * frequency * (t + bend)
                fade = smooth(t/attack)*smooth((length-t)/release)*math.exp(-decay*t)
                value = fade*sum(amplitude*math.exp(-damping*t)*math.sin(phase*ratio) for ratio, amplitude, damping in modes)
            mix[offset+n] += gain * value
    peak = max(map(abs, mix)) or 1.
    return [round(s * peak_level / peak * 32767) for s in mix]


def wav(samples, dest):
    with wave.open(str(dest), 'wb') as f:
        f.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
        f.writeframes(struct.pack(f'<{len(samples)}h', *samples))


def mp3(source, dest):
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', str(source), '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '96k', str(dest)], check=True)


def main():
    preview_only = len(sys.argv) == 3 and sys.argv[1] == '--preview-only'
    if not preview_only:
        OUT.mkdir(parents=True, exist_ok=True)
        NATIVE.mkdir(parents=True, exist_ok=True)
    reel = [0] * round(.3 * RATE)
    for name, recipe in SCORE.items():
        samples = render(*recipe)
        if not preview_only:
            native = NATIVE / f'{name}.wav'
            wav(samples, native)
            mp3(native, OUT / f'{name}.mp3')
        reel.extend(samples + [0] * round(.71 * RATE))
    if len(sys.argv) > 1:
        with tempfile.TemporaryDirectory() as temp:
            raw = Path(temp) / 'reel.wav'
            wav(reel, raw)
            mp3(raw, Path(sys.argv[-1]))


if __name__ == '__main__':
    main()
