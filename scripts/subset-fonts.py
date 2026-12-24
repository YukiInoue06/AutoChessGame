#!/usr/bin/env python3
"""
画面で使う文字だけを抜き出した Web フォントを vendor/fonts/ に作る。

日本語フォントは1書体で1〜2MBあるので、src/ と index.html に出てくる文字に絞る。
**画面の文言に新しい漢字を足したら、これを実行し直すこと。**
忘れても、足りない文字だけ端末のフォントで表示される（読めなくなりはしない）。

    pip install fonttools brotli
    npm i --prefix /tmp/fonts @fontsource/cinzel @fontsource/shippori-mincho-b1 @fontsource/zen-kaku-gothic-new
    python3 scripts/subset-fonts.py /tmp/fonts/node_modules/@fontsource
"""

import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "vendor/fonts"

UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
ASCII = "".join(map(chr, range(0x20, 0x7F)))
KANA = "".join(map(chr, [*range(0x3041, 0x3097), *range(0x30A1, 0x30FD)]))


def used_characters():
    """ソースから、コメントを除いて使われている文字を集める"""
    text = (ROOT / "index.html").read_text()
    for path in sorted((ROOT / "src").rglob("*")):
        if path.suffix not in {".js", ".css"}:
            continue
        body = re.sub(r"/\*.*?\*/", "", path.read_text(), flags=re.S)
        text += re.sub(r"(^|\s)//\s.*$", "", body, flags=re.M)
    return "".join(sorted({c for c in text if ord(c) > 0x7E}))


def cut(src, chars, tmp):
    """src から chars を抜き出して tmp に置く。1文字も無ければ None"""
    font = TTFont(src)
    if not any(ord(c) in font.getBestCmap() for c in chars):
        return None
    options = subset.Options(layout_features=["kern", "palt", "vert"], hinting=False)
    options.drop_tables += ["vhea", "vmtx", "VORG", "BASE"]
    cutter = subset.Subsetter(options)
    cutter.populate(text=chars)
    cutter.subset(font)
    font.flavor = None
    font.save(tmp)
    return tmp


def build(source, package, weight, chars, name):
    """fontsource は latin と japanese に分かれているので、抜き出してから1つに戻す"""
    files = source / package / "files"
    parts = []
    left = set(chars)
    for part in ("latin", "japanese"):
        src = files / f"{package}-{part}-{weight}-normal.woff2"
        if not src.exists():
            continue
        cmap = TTFont(src).getBestCmap()
        mine = {c for c in left if ord(c) in cmap}
        left -= mine
        if mine and (tmp := cut(src, "".join(mine), OUT / f"_{part}.ttf")):
            parts.append(tmp)
    font = Merger().merge([str(p) for p in parts]) if len(parts) > 1 else TTFont(parts[0])
    font.flavor = "woff2"
    font.save(OUT / name)
    for p in parts:
        p.unlink()
    size = (OUT / name).stat().st_size / 1024
    print(f"{name}: {len(chars) - len(left)}文字 {size:.0f}KB  無い文字: {''.join(sorted(left))}")


def main():
    source = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    chars = "".join(sorted(set(ASCII + KANA + used_characters())))
    build(source, "cinzel", 800, UPPER, "cinzel-800.woff2")
    build(source, "shippori-mincho-b1", 800, chars, "shippori-mincho-b1-800.woff2")
    build(source, "zen-kaku-gothic-new", 500, chars, "zen-kaku-gothic-new-500.woff2")
    build(source, "zen-kaku-gothic-new", 700, chars, "zen-kaku-gothic-new-700.woff2")


if __name__ == "__main__":
    main()
