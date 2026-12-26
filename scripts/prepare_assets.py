# -*- coding: utf-8 -*-
"""准备演示素材：复制真实三元组、压缩原项目图片、复制登录视频。"""
from __future__ import annotations

import shutil
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SRC = Path(r"C:\Users\17298\Desktop\新建文件夹\计算机设计大赛\可视化源码")
VUE = SRC / "sdmz-vue-win" / "sdmz-vue"
IMG = ROOT / "static" / "assets" / "img"
BOOKS = ROOT / "static" / "assets" / "books"
AVATARS = ROOT / "static" / "assets" / "avatars"
VIDEO = ROOT / "static" / "assets" / "video"
DATA = ROOT / "data" / "triples"

for p in (IMG, BOOKS, AVATARS, VIDEO, DATA):
    p.mkdir(parents=True, exist_ok=True)

# 真实知识图谱四书三元组
for i, key in enumerate(["hongloumeng", "sanguoyanyi", "shuihuzhuan", "xiyouji"], 1):
    shutil.copyfile(SRC / "sdmz-django" / "sdmz-django" / "import" / f"triples{i}.txt", DATA / f"{key}.txt")

# 首页轮播：m1 三国 / m2 红楼雪梅 / m3 红楼群芳 / m4 水浒 / m5 西游
banners = [
    ("m1.png", "banner-sanguo.jpg"),
    ("m2.png", "banner-honglou-plum.jpg"),
    ("m3.png", "banner-honglou.jpg"),
    ("m4.png", "banner-shuihu.jpg"),
    ("m5.png", "banner-xiyou.jpg"),
]
for src_name, dst_name in banners:
    src = VUE / "src" / "assets" / "home" / src_name
    if not src.exists():
        print("MISSING banner", src)
        continue
    im = Image.open(src).convert("RGB")
    if im.width > 1800:
        im = im.resize((1800, round(im.height * 1800 / im.width)), Image.LANCZOS)
    im.save(IMG / dst_name, "JPEG", quality=84, optimize=True, progressive=True)
    print("banner", dst_name, im.size, (IMG / dst_name).stat().st_size // 1024, "KB")

# 四书封面
covers = {
    "三国演义.png": "sanguoyanyi.webp",
    "水浒传.png": "shuihuzhuan.webp",
    "西游记.png": "xiyouji.webp",
    "红楼梦.png": "hongloumeng.webp",
}
for src_name, dst_name in covers.items():
    src = VUE / "src" / "assets" / "home" / src_name
    if not src.exists():
        print("MISSING cover", src)
        continue
    im = Image.open(src).convert("RGB")
    im.thumbnail((520, 760), Image.LANCZOS)
    im.save(BOOKS / dst_name, "WEBP", quality=90, method=6)
    print("cover", dst_name, im.size, (BOOKS / dst_name).stat().st_size // 1024, "KB")

# 默认头像素材
for src_name, dst_name in [("1.png", "avatar1.png"), ("2.png", "avatar2.png")]:
    src = VUE / "src" / "assets" / "images" / "avatars" / src_name
    if src.exists():
        shutil.copyfile(src, AVATARS / dst_name)

# 登录页背景视频
video_src = VUE / "src" / "assets" / "video" / "login.mp4"
if video_src.exists():
    shutil.copyfile(video_src, VIDEO / "login.mp4")
    print("video copied", (VIDEO / "login.mp4").stat().st_size // 1024, "KB")

# 站点图标与品牌标识使用自绘 SVG（见 static/assets 下文件），不使用原 logo.png
print("done")
