#!/usr/bin/env python3
"""Generate LetMeRead toolbar icons (no third-party deps).

Motif: indigo rounded square with three white "text lines" (the bottom one
short) — evokes a page being read. Run: python3 tools/generate-icons.py
"""
import os
import struct
import zlib

BG = (99, 102, 241, 255)      # indigo #6366f1
FG = (255, 255, 255, 255)     # white
TRANSPARENT = (0, 0, 0, 0)

SIZES = (16, 32, 48, 128)
OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "icons")


def rounded(x, y, w, h, r):
    """Is pixel (x, y) inside a rounded rect of size w*h with corner radius r?"""
    if x < 0 or y < 0 or x >= w or y >= h:
        return False
    cx = min(max(x, r), w - 1 - r)
    cy = min(max(y, r), h - 1 - r)
    dx = x - cx
    dy = y - cy
    return dx * dx + dy * dy <= r * r


def build(size):
    pad = max(1, round(size * 0.09))
    radius = max(2, round(size * 0.22))
    inner = size - 2 * pad

    # three text lines: (top_fraction, height_fraction, width_fraction)
    lines = [(0.30, 0.11, 0.62), (0.50, 0.11, 0.62), (0.70, 0.11, 0.40)]
    line_left = pad + round(inner * 0.16)

    px = []
    for y in range(size):
        for x in range(size):
            if not rounded(x, y, size, size, radius):
                px.append(TRANSPARENT)
                continue
            color = BG
            for top_f, h_f, w_f in lines:
                ly = pad + round(inner * top_f)
                lh = max(1, round(inner * h_f))
                lw = round(inner * w_f)
                if ly <= y < ly + lh and line_left <= x < line_left + lw:
                    color = FG
                    break
            px.append(color)
    return px


def write_png(path, size, pixels):
    raw = bytearray()
    for y in range(size):
        raw.append(0)  # filter type: none
        for x in range(size):
            raw.extend(pixels[y * size + x])

    def chunk(tag, data):
        out = struct.pack(">I", len(data)) + tag + data
        return out + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    sig = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)  # 8-bit RGBA
    idat = zlib.compress(bytes(raw), 9)
    with open(path, "wb") as f:
        f.write(sig + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b""))


def main():
    out = os.path.abspath(OUT_DIR)
    os.makedirs(out, exist_ok=True)
    for s in SIZES:
        path = os.path.join(out, f"icon-{s}.png")
        write_png(path, s, build(s))
        print("wrote", path)


if __name__ == "__main__":
    main()
