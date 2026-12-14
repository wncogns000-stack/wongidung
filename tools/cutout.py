"""손그림 사진에서 종이 배경을 지우고, 흰 스티커 테두리를 둘러 게임용 투명 PNG로 저장합니다.

    python3 tools/cutout.py 사진.png public/img/hero-red.png

- 필요한 것: Python 3, numpy, Pillow  (pip install numpy pillow)
- 밝은 종이 위에 색연필·크레파스·사인펜으로 그린 그림을 찍은 사진에 맞춰져 있습니다.
- 색이 옅거나 종이가 어두우면 --sat(색 기준)이나 --dark(검은 선 기준)를 바꿔 보세요.
"""
import argparse
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def components(mask):
    """8방향으로 이어진 덩어리마다 번호, 크기, 범위를 구한다."""
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    sizes, boxes, n = [], [], 0
    for y0, x0 in zip(*np.nonzero(mask)):
        if lab[y0, x0]:
            continue
        n += 1
        q = deque([(y0, x0)]); lab[y0, x0] = n
        cnt, y1, y2, x1, x2 = 0, y0, y0, x0, x0
        while q:
            y, x = q.popleft(); cnt += 1
            y1, y2, x1, x2 = min(y1, y), max(y2, y), min(x1, x), max(x2, x)
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = n; q.append((yy, xx))
        sizes.append(cnt); boxes.append((y1, y2, x1, x2))
    return lab, sizes, boxes


def cutout(src, dst, sat_t=.12, dark_t=125, close=5, border=10, height=360):
    rgb = np.asarray(Image.open(src).convert('RGB')).astype(float)
    mx, mn = rgb.max(2), rgb.min(2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
    color = Image.fromarray(((sat > sat_t) * 255).astype(np.uint8))      # 색이 있는 곳
    dark = Image.fromarray(((mx < dark_t) * 255).astype(np.uint8))       # 검은 선
    color = color.filter(ImageFilter.MaxFilter(close)).filter(ImageFilter.MinFilter(close))
    dark = dark.filter(ImageFilter.MaxFilter(3))
    fg = np.maximum(np.asarray(color), np.asarray(dark))
    # 바깥 배경과 이어지지 않은 구멍(몸통 속 종이 반점, 왕관 속)은 그림으로 친다
    h, w = fg.shape
    pad = np.zeros((h + 2, w + 2), np.uint8); pad[1:-1, 1:-1] = fg
    pim = Image.fromarray(pad).copy()            # fromarray 결과는 읽기 전용이라 copy 해야 칠할 수 있음
    ImageDraw.floodfill(pim, (0, 0), 128, thresh=0)
    filled = np.asarray(pim)[1:-1, 1:-1] != 128
    # 가장 큰 덩어리와 그 근처 조각만 남기고 먼지는 버린다
    lab, sizes, boxes = components(filled)
    big = int(np.argmax(sizes))
    y1, y2, x1, x2 = boxes[big]
    keep = np.zeros_like(filled)
    for i, (s, (a, b, c, d)) in enumerate(zip(sizes, boxes)):
        if i == big or (s >= 25 and a >= y1 - 40 and b <= y2 + 40 and c >= x1 - 40 and d <= x2 + 40):
            keep |= lab == i + 1
    # 스캔한 것처럼 종이 회색을 거의 흰색으로
    paper = np.median(rgb[~keep], axis=0)
    white = paper.max() + 6
    lev = np.clip((rgb - 18) * 255 / (white - 18), 0, 255).astype(np.uint8)
    img = Image.fromarray(lev).convert('RGBA')
    img.putalpha(Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.7)))
    # 흰 스티커 테두리: 어두운 밤하늘에서도 검은 선이 보이게
    R = border
    canvas = Image.new('L', (w + 2 * R + 4, h + 2 * R + 4), 0)
    canvas.paste(Image.fromarray((keep * 255).astype(np.uint8)), (R + 2, R + 2))
    halo = canvas.filter(ImageFilter.MaxFilter(2 * R + 1)).filter(ImageFilter.GaussianBlur(1.2))
    sticker = Image.new('RGBA', canvas.size, (255, 255, 255, 0))
    sticker.putalpha(halo.point(lambda v: v * 242 // 255))
    sticker.alpha_composite(img, (R + 2, R + 2))
    sticker = sticker.crop(sticker.getbbox())
    sticker = sticker.resize((round(sticker.width * height / sticker.height), height), Image.LANCZOS)
    sticker.save(dst, optimize=True)
    print(f'{dst}: {sticker.width}x{sticker.height}')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='손그림 사진 → 게임용 투명 PNG')
    ap.add_argument('src'); ap.add_argument('dst')
    ap.add_argument('--sat', type=float, default=.12, help='이보다 채도가 높으면 그림으로 봄 (기본 0.12)')
    ap.add_argument('--dark', type=int, default=125, help='이보다 어두우면 그림(검은 선)으로 봄 (기본 125)')
    ap.add_argument('--height', type=int, default=360, help='저장할 높이(px)')
    a = ap.parse_args()
    cutout(a.src, a.dst, a.sat, a.dark, height=a.height)
