#!/usr/bin/env python3
"""Draws Nerdium's icon, an element tile: windows/nerdium.ico, docs/icon.png and linux/nerdium.svg. Needs Pillow, and a bold sans font."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT, BLUE = Path(__file__).resolve().parent.parent, '#234f8f'
BOLD = next(f for f in [*sys.argv[1:], '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', 'C:/Windows/Fonts/segoeuib.ttf'] if Path(f).exists())


def tile(s):
    k = 4; n = s * k; im = Image.new('RGBA', (n, n)); d = ImageDraw.Draw(im); small = s < 40
    d.rounded_rectangle((0, 0, n - 1, n - 1), n * .2, fill=BLUE)
    d.text((n * .5, n * (.5 if small else .58)), 'Nr', font=ImageFont.truetype(BOLD, int(n * (.62 if small else .5))), fill='white', anchor='mm')
    if not small:
        d.text((n * .13, n * .11), '119', font=ImageFont.truetype(BOLD, int(n * .14)), fill='#bcd0ee', anchor='lt')
    return im.resize((s, s), Image.LANCZOS)


sizes = [16, 20, 24, 32, 48, 64, 256]
pics = [tile(s) for s in sizes]
pics[-1].save(ROOT / 'windows' / 'nerdium.ico', sizes=[(s, s) for s in sizes], append_images=pics[:-1]); pics[-1].save(ROOT / 'docs' / 'icon.png')
(ROOT / 'linux' / 'nerdium.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="13" fill="{BLUE}"/><g fill="none" stroke="#fff" stroke-width="5.500" stroke-linecap="round" stroke-linejoin="round"><path d="M14 50V26L31 50V26M42 50V35M42 42q1-7 9-7"/></g><text x="8" y="17" font-family="monospace" font-weight="700" font-size="10" fill="#bcd0ee">119</text></svg>\n')
