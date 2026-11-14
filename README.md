# ಎಲ್ಲರ ಪುಸ್ತಕ — Yellara Pustaka

An art-first, Markdown-driven static website for **Yellara Pustaka (ಎಲ್ಲರ ಪುಸ್ತಕ)**, an independent Kannada children's picture & art-book publisher—designed to run for free on **GitHub Pages** with zero external dependencies and easy editing for designers and contributors.

---

## Features

- **Art-First Gallery Layout**: Warm archival paper palette, uncropped museum-style mattes respecting each book's real aspect ratio (`4"×3"`, `A5`, `8"×8"`, `A4`, `240mm×180mm`, `demy 1/4`), and click-to-zoom cover artwork inspection.
- **Complete 27-Book Catalog**: All three collections transcribed from `reference/yellara-pustaka.pdf` with original cover artwork:
  1. **ಮಕ್ಕಳ ಚಿತ್ರಪುಸ್ತಕಗಳು** (*Illustrated Picture Books*, 8 books)
  2. **ಶಬ್ದರಹಿತ ಚಿತ್ರ ಪುಸ್ತಕಗಳು** (*Wordless Picture Books*, 3 books)
  3. **ಮಕ್ಕಳೇ ರಚಿಸಿದ ಮಕ್ಕಳ ಚಿತ್ರಪುಸ್ತಕಗಳು** (*Books Created by Children*, 16 books)
- **Markdown-Based Publishing**: Every book is a single human-readable `.md` file in `content/books/`.
- **Bilingual Experience**: Toggle seamlessly between **ಕನ್ನಡ + EN** and **ಕನ್ನಡ ಮಾತ್ರ (Kannada Only)**.
- **Instant Filtering & Search**: Filter by collection, art medium (Watercolor, Warli, Collage, Textile/Stitch, Drawing/Scribbling, Accordion), or search by title, artist, or theme.
- **Book Bag & Payment-Ready Architecture**: Visitors can add individual books or sets into a persistent **ಪುಸ್ತಕ ಚೀಲ (Book Bag)** and send a pre-formatted order on **WhatsApp** (`+91 6363 473 466`), copy the order list, or call (`+91 91411 84535`). Built-in hooks in `src/scripts/checkout.js` support future **UPI** or **Razorpay** activation via `content/site.json`.
- **Zero Dependencies**: Builds with plain Node.js (`>=18`)—fast, reliable, and clean on GitHub Actions.

---

## Quick Start (Local Development)

Requires Node.js 18+:

```bash
# Build static site into dist/
npm run build

# Start local preview server with live auto-rebuild at http://127.0.0.1:4000/
npm run dev
```

To re-extract and optimize images from `reference/yellara-pustaka.pdf` (requires Python 3 + Pillow + `poppler-utils`):
```bash
npm run assets
```

---

## Deploying to GitHub Pages (CI/CD)

1. Initialize git in this repository and push to GitHub on branch `main`:
   ```bash
   git init
   git add .
   git commit -m "Initial Yellara Pustaka website"
   git branch -M main
   git remote add origin https://github.com/<your-username>/yellara-pustaka.git
   git push -u origin main
   ```
2. On GitHub, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. Every push to `main` runs `.github/workflows/deploy.yml`, builds all Markdown files into static HTML in `dist/`, and publishes automatically.

For designer-friendly instructions on editing books, changing colors/fonts, and adding new releases, see [DESIGNER_GUIDE.md](DESIGNER_GUIDE.md).
