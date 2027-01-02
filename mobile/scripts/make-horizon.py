"""Renders the two background images in assets/images. Needs numpy and Pillow.

    python -X utf8 scripts/make-horizon.py            (from mobile/)
    python -X utf8 scripts/make-horizon.py OUT_DIR    (write somewhere else)

Everything is drawn from fixed seeds, so the same library versions give the same files.
"""
import io
import sys
from pathlib import Path

import numpy as np
from PIL import Image

W, H = 720, 1600
HORIZON_BUDGET = 60 * 1024
GRAIN_BUDGET = 12 * 1024

# Color of the scene by height (0 top, 1 bottom), before any light or texture.
SKY = [
    (0.00, '#1a2450'), (0.10, '#263264'), (0.20, '#3d4678'), (0.29, '#59598a'),
    (0.36, '#756e95'), (0.41, '#8b788f'), (0.44, '#a07b84'), (0.462, '#b68070'),
    (0.482, '#c48656'), (0.494, '#b06a4c'), (0.510, '#824a4e'), (0.53, '#4a3a4e'), (1.00, '#4a3a4e'),
]
SEA = [(0.00, '#232c46'), (0.505, '#232c46'), (0.53, '#121d38'), (0.60, '#0d1529'), (1.00, '#0d1529')]
GROUND = [
    (0.00, '#30262a'), (0.62, '#32272a'), (0.70, '#2a2123'), (0.80, '#1b1619'),
    (0.90, '#0f0e13'), (0.97, '#08090e'), (1.00, '#07080d'),
]


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(img, sx, sy):
    """Gaussian blur with mirrored edges, sigma in pixels per axis."""
    if img.ndim == 3:
        return np.dstack([blur(img[..., c], sx, sy) for c in range(img.shape[2])])
    for axis, s in ((0, sy), (1, sx)):
        if s <= 0:
            continue
        pad = min(int(s * 3) + 1, img.shape[axis] - 1)
        widths = [(0, 0), (0, 0)]
        widths[axis] = (pad, pad)
        big = np.pad(img, widths, mode='reflect')
        n = big.shape[axis]
        shape = [1, 1]
        shape[axis] = -1
        gain = np.exp(-2 * (np.pi * np.fft.rfftfreq(n) * s) ** 2).reshape(shape)
        big = np.fft.irfft(np.fft.rfft(big, axis=axis) * gain, n=n, axis=axis)
        img = np.take(big, range(pad, n - pad), axis=axis)
    return img


def noise(rng, sx, sy):
    """Smooth noise, mean 0 and standard deviation 1."""
    n = blur(rng.standard_normal((H, W)), sx, sy)
    return (n - n.mean()) / n.std()


def ramp(stops, v):
    ys = [s[0] for s in stops]
    rgb = np.array([[int(s[1][i:i + 2], 16) / 255 for i in (1, 3, 5)] for s in stops])
    return np.stack([np.interp(v, ys, rgb[:, c]) for c in range(3)], axis=-1)


def horizon():
    rng = np.random.default_rng(2112)
    y, x = np.mgrid[0:H, 0:W]
    u, v = (x + 0.5) / W, (y + 0.5) / H

    # Sky. The warm band sags and swells from left to right, so its edge is never a ruled line.
    drift = 0.010 * noise(rng, 190, 60) + 0.004 * noise(rng, 70, 22)
    near = smoothstep(0.20, 0.46, v)
    sky = to_linear(ramp(SKY, np.where(v < 0.47, v + drift * near, v)))

    sun = np.exp(-(((u - 0.66) / 0.42) ** 2))
    sky *= (1 + near * (0.50 * sun - 0.38))[..., None]
    low = np.exp(-(((v - 0.484) / 0.036) ** 2))
    sky += (low * sun * 0.085)[..., None] * np.array([1.0, 0.46, 0.20])
    # Away from the sun the band cools to rose.
    sky *= 1 + (low * (1 - sun))[..., None] * np.array([-0.10, -0.06, 0.55])

    # Cloud streaks: long, thin, lit from below near the horizon and bluish higher up.
    streak = 0.6 * noise(rng, 150, 9) + 0.5 * noise(rng, 60, 5) + 0.5 * noise(rng, 220, 26)
    band = np.exp(-(((v - 0.405) / 0.075) ** 2))
    dark = smoothstep(0.1, 1.9, streak) * band
    lit = smoothstep(0.3, 2.0, -streak) * band
    sky *= 1 - dark[..., None] * np.array([0.34, 0.30, 0.20])
    sky += (lit * (0.35 + sun))[..., None] * np.array([0.080, 0.040, 0.034])

    # Sea, with broken light under the sun.
    sea = to_linear(ramp(SEA, v))
    ripple = noise(rng, 38, 1.6)
    glint = np.exp(-(((u - 0.66) / 0.20) ** 2)) * smoothstep(0.62, 0.50, v)
    sea *= (1 + 0.16 * ripple)[..., None]
    sea += (glint * np.clip(0.5 + 0.5 * ripple, 0, 2) * 0.020)[..., None] * np.array([1.0, 0.55, 0.38])

    # Wet ground: near black and warm, with faint mirrored light.
    ground = to_linear(ramp(GROUND, v))
    fade = smoothstep(0.96, 0.72, v)
    mirror = np.exp(-(((u - 0.64) / 0.26) ** 2)) * smoothstep(0.60, 0.64, v) * smoothstep(0.90, 0.64, v)
    ground += (mirror * 0.022)[..., None] * np.array([1.0, 0.62, 0.50])
    ground *= (1 + fade * (0.20 * noise(rng, 90, 7) + 0.14 * noise(rng, 30, 3) + 0.20 * sun - 0.14))[..., None]

    # Edges between the three, each with its own softness, and a low headland on the right.
    land = 0.503 + 0.0012 * noise(rng, 60, 400)
    land -= 0.013 * smoothstep(0.74, 1.04, u + 0.02 * noise(rng, 30, 400))
    shore = 0.612 + 0.010 * (u - 0.5) + 0.0010 * noise(rng, 90, 500)
    k_sea = smoothstep(-0.015, 0.013, v - land)[..., None]
    k_ground = smoothstep(-0.012, 0.014, v - shore)[..., None]
    img = sky * (1 - k_sea) + sea * k_sea
    img = img * (1 - k_ground) + ground * k_ground

    # Lens: out of focus, a little bloom, vignette, slow uneven exposure.
    img = blur(img, 5, 5)
    img = 0.86 * img + 0.14 * blur(img, 60, 60)
    r2 = ((u - 0.5) / 0.5) ** 2 * 0.55 + ((v - 0.46) / 0.54) ** 2 * 0.45
    img *= (1 - 0.30 * r2)[..., None]
    img *= (1 + 0.045 * noise(rng, 120, 120) * (1 - v ** 6))[..., None]

    out = to_srgb(img)
    end = smoothstep(0.93, 1.0, v)[..., None]
    out = out * (1 - end) + np.array([7, 8, 13]) / 255 * end

    # Noise of about two levels hides 8-bit steps. 1.8 is the strength that survived WebP best: with
    # less, or with 2.4, the 16 px blocks of the codec showed more.
    luma = blur(rng.standard_normal((H, W)), 0.7, 0.7)
    out = out * 255 + (luma / luma.std() * 1.8)[..., None] + rng.uniform(-0.5, 0.5, (H, W, 1))
    return Image.fromarray(np.clip(np.rint(out), 0, 255).astype(np.uint8))


def grain(size=128):
    """Seamless film grain. White is weaker than black because it shows more on a dark screen."""
    rng = np.random.default_rng(35)
    f = np.fft.fftfreq(size)
    r = np.hypot(f[:, None], f[None, :])
    spectrum = np.fft.fft2(rng.standard_normal((size, size)))
    n = np.fft.ifft2(spectrum * np.exp(-((r / 0.34) ** 2)) * (1 - np.exp(-((r / 0.05) ** 2)))).real
    n /= n.std()
    alpha = np.rint(np.minimum(np.abs(n), 2.5) * np.where(n > 0, 2.4, 6))
    tone = np.where(n > 0, 255, 0)
    return Image.fromarray(np.dstack([tone, tone, tone, alpha]).astype(np.uint8), 'RGBA')


def encode_under(img, budget):
    """Best lossy quality that fits the budget."""
    for quality in range(98, 20, -1):
        buf = io.BytesIO()
        img.save(buf, 'WEBP', quality=quality, method=6)
        if buf.tell() <= budget:
            return buf.getvalue(), quality
    raise SystemExit(f'cannot fit {budget} bytes')


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent.parent / 'assets/images'
    out.mkdir(parents=True, exist_ok=True)
    data, quality = encode_under(horizon(), int(HORIZON_BUDGET * 0.95))
    (out / 'horizon-dusk.webp').write_bytes(data)
    print('horizon-dusk.webp', len(data), 'bytes, quality', quality)

    buf = io.BytesIO()
    grain().save(buf, 'WEBP', lossless=True, method=6, exact=True)
    if buf.tell() > GRAIN_BUDGET:
        raise SystemExit('grain is over budget')
    (out / 'grain.webp').write_bytes(buf.getvalue())
    print('grain.webp', buf.tell(), 'bytes')


if __name__ == '__main__':
    main()
