import math, random, struct, wave
from pathlib import Path

sr = 48000
duration = 30.5
n = int(sr * duration)
random.seed(7)
# A restrained, original electronic bed in C minor with a soft pulse and no sampled material.
progression = [55.0, 65.41, 73.42, 61.74]  # A1, C2, D2, B1-ish movement
steps = [0, 3, 7, 10]

out = Path(__file__).parent / 'public/audio/bgm.wav'
out.parent.mkdir(parents=True, exist_ok=True)
with wave.open(str(out), 'w') as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(sr)
    frames = bytearray()
    for i in range(n):
        t = i / sr
        beat = t * 2.0  # 120 BPM
        bar = int(beat // 4) % len(progression)
        root = progression[bar]
        pulse = beat % 1.0
        # Low pad and a gentle, bright arpeggio.
        pad = math.sin(2 * math.pi * root * t) * 0.065
        pad += math.sin(2 * math.pi * root * 2 * t) * 0.025
        arp_index = int((beat * 2) % len(steps))
        arp_freq = root * (2 ** (steps[arp_index] / 12)) * 2
        arp_env = max(0.0, 1.0 - ((beat * 2) % 1.0)) ** 2
        arp = math.sin(2 * math.pi * arp_freq * t) * 0.035 * arp_env
        # Kick and hat transient, leaving room for narration.
        kick_phase = (t % 0.5)
        kick = math.sin(2 * math.pi * (90 - 55 * min(kick_phase / 0.12, 1)) * kick_phase) * max(0.0, 1 - kick_phase / 0.12) * 0.16
        hat_phase = (t % 0.25)
        hat = (random.random() * 2 - 1) * max(0.0, 1 - hat_phase / 0.035) * 0.025
        signal = pad + arp + kick + hat
        # Smooth 1s in/out for clean joins.
        fade = min(1.0, t / 1.0, (duration - t) / 1.0)
        signal *= max(0.0, fade)
        left = signal * (0.96 + 0.04 * math.sin(2 * math.pi * 0.12 * t))
        right = signal * (0.96 + 0.04 * math.cos(2 * math.pi * 0.11 * t))
        frames += struct.pack('<hh', int(max(-1, min(1, left)) * 32767), int(max(-1, min(1, right)) * 32767))
    wf.writeframes(frames)
print(out, out.stat().st_size)
