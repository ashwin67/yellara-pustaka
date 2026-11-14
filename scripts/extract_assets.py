#!/usr/bin/env python3
"""Extract and web-optimize book cover artwork and publisher logo from the catalog PDF."""

import os
import subprocess
import tempfile
from pathlib import Path
from PIL import Image, ImageChops, ImageOps

ROOT = Path(__file__).resolve().parent.parent
PDF_PATH = ROOT / "reference" / "yellara-pustaka.pdf"
RAW_DIR = Path("/tmp/pdf_extracted")
OUT_IMAGES = ROOT / "public" / "images"
OUT_BOOKS = OUT_IMAGES / "books"

# Mapping from pdfimages output index to semantic web filename
BOOK_IMAGE_MAP = {
    "img-009.jpg": "01-modala-odu.jpg",
    "img-012.jpg": "02-ruchi.jpg",
    "img-015.jpg": "03-eke-beku-kannada.jpg",
    "img-018.jpg": "04-naviloora-sante.jpg",
    "img-023.jpg": "05-kallangadi-subbu.jpg",
    "img-028.jpg": "06-nota.jpg",
    "img-033.jpg": "07-nodi-nede.jpg",
    "img-038.jpg": "08-tomato-fish.jpg",
    "img-047.jpg": "09-aane-mattu-hudugi.jpg",
    "img-052.jpg": "10-beeja.jpg",
    "img-057.jpg": "11-hunja.jpg",
    "img-067.jpg": "12-ankalipiya-chitragalu.jpg",
    "img-073.jpg": "13-biscuit.jpg",
    "img-079.jpg": "14-birthday-party.jpg",
    "img-082.jpg": "15-chitte.jpg",
    "img-085.jpg": "16-gudde-kallu.jpg",
    "img-088.jpg": "17-halli-pizza.jpg",
    "img-091.jpg": "18-hedarida-jenu.jpg",
    "img-094.jpg": "19-hori-mattu-emme.jpg",
    "img-097.jpg": "20-lakshmi-hoovu.jpg",
    "img-100.jpg": "21-mantralaya-chitralaya.jpg",
    "img-103.jpg": "22-mavinakayi-uppinakayi.jpg",
    "img-106.jpg": "23-nanna-chappali.jpg",
    "img-109.jpg": "24-neeliya-neelala-koda.jpg",
    "img-112.jpg": "25-nanna-kanasina-shaale.jpg",
    "img-115.jpg": "26-pennu.jpg",
    "img-118.jpg": "27-pretty.jpg",
}


def ensure_raw_images() -> Path:
    """Use /tmp/pdf_extracted if present, else extract from the PDF."""
    if RAW_DIR.exists() and (RAW_DIR / "img-000.jpg").exists():
        return RAW_DIR
    if not PDF_PATH.exists():
        raise FileNotFoundError(f"PDF not found at {PDF_PATH}")
    tmp_dir = Path(tempfile.mkdtemp(prefix="yp_pdf_"))
    subprocess.run(
        ["pdfimages", "-j", str(PDF_PATH), str(tmp_dir / "img")],
        check=True,
    )
    return tmp_dir


def trim_outer_edge(img: Image.Image, threshold: int = 235, pad: int = 48) -> Image.Image:
    """Trim uniform near-white border from the logo while leaving balanced padding."""
    gray = img.convert("L")
    mask = gray.point(lambda p: 255 if p < threshold else 0)
    bbox = mask.getbbox()
    if not bbox:
        return img
    cropped = img.crop(bbox)
    w, h = cropped.size
    canvas = Image.new("RGB", (w + pad * 2, h + pad * 2), (255, 255, 255))
    canvas.paste(cropped, (pad, pad))
    return canvas


def optimize_and_save(src: Path, dest: Path, max_dim: int = 1400, quality: int = 86, is_logo: bool = False) -> tuple[int, int]:
    """Resize preserving aspect ratio and save progressive RGB JPEG."""
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im)
        if im.mode != "RGB":
            im = im.convert("RGB")
        if is_logo:
            # Trim thin dark outer scanner edge first if present, then trim white space
            w, h = im.size
            im = im.crop((40, 40, w - 40, h - 40))
            im = trim_outer_edge(im, threshold=230, pad=120)
        if max(im.size) > max_dim:
            resample = getattr(Image, "Resampling", Image).LANCZOS
            im.thumbnail((max_dim, max_dim), resample)
        dest.parent.mkdir(parents=True, exist_ok=True)
        im.save(dest, "JPEG", quality=quality, optimize=True, progressive=True)
        return im.size


def main() -> None:
    raw_dir = ensure_raw_images()
    OUT_BOOKS.mkdir(parents=True, exist_ok=True)

    logo_src = raw_dir / "img-000.jpg"
    logo_dest = OUT_IMAGES / "logo.jpg"
    lw, lh = optimize_and_save(logo_src, logo_dest, max_dim=800, quality=90, is_logo=True)
    print(f"Logo -> {logo_dest.relative_to(ROOT)} ({lw}x{lh})")

    for src_name, dest_name in BOOK_IMAGE_MAP.items():
        src_path = raw_dir / src_name
        if not src_path.exists():
            raise FileNotFoundError(f"Missing extracted image: {src_path}")
        dest_path = OUT_BOOKS / dest_name
        w, h = optimize_and_save(src_path, dest_path, max_dim=1400, quality=86)
        print(f"Book -> {dest_path.relative_to(ROOT)} ({w}x{h})")


if __name__ == "__main__":
    main()
