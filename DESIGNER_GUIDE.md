# Designer's Guide to Editing & Customizing Yellara Pustaka 🎨📖

Welcome! This website was built so you can update books, change colors, adjust typography, and publish live updates—**without touching complex code or paying for any server**.

Every time you edit a Markdown (`.md`) file or CSS file and push (or save directly on GitHub.com), GitHub Actions automatically rebuilds the HTML and updates your live website in about 30 seconds.

---

## 1. Folder Tour (What Lives Where)

| Folder / File | What it is | When you'll edit it |
|---|---|---|
| `content/books/*.md` | One Markdown file per book | Adding a new book, updating a price, editing Kannada/English text |
| `content/site.json` | Publisher intro, contact numbers, collection descriptions, payment settings | Updating phone/WhatsApp/Instagram, changing intro text, turning on Razorpay/UPI later |
| `public/images/books/` | Cover artwork JPEGs | Adding a cover image for a new book or replacing a cover scan |
| `src/styles/theme.css` | All visual styling (colors, fonts, card frames, spacing) | Customizing the visual design! |
| `src/templates/index.html` & `book.html` | HTML page layouts | Rearranging sections or adding new UI elements |

---

## 2. How to Edit an Existing Book (Even Directly on GitHub.com!)

1. Open `content/books/` (for example, [`content/books/08-tomato-fish.md`](content/books/08-tomato-fish.md)).
2. Click the **pencil (Edit)** icon on GitHub—or open the file in your code editor.
3. The top section between `---` and `---` holds the book details:

```yaml
---
id: "08-tomato-fish"
order: 8
catalog_number: 8
title: "ಟೊಮಾಟೊ ಫಿಶ್"
title_en: "Tomato Fish"
collection: "chitra-pustaka"
author: "ಕೈಲಾಶ್ ತಿಪಟೂರು • ವನಿತಾ ಅಣ್ಣಯ್ಯ ಯಾಜಿ"
author_en: "Kailash Tiptur & Vanita Annayya Yaji"
art_style: "ಬಟ್ಟೆ ಮತ್ತು ಕಸೂತಿ ಕಲೆ"
art_style_en: "Textile & Stitch Art"
art_medium: "textile"
size: "8\"x8\""
price: 150
cover: "images/books/08-tomato-fish.jpg"
featured: true
summary_en: "Crafted with hand-stitched cloth and fabric appliqué..."
---
```

4. Everything **below** the second `---` is normal Markdown text for the Kannada book description. You can write paragraphs separated by blank lines, use `**bold**` or `*italic*`, or bullet points (`- item`).
5. Save & commit to `main`—GitHub automatically rebuilds the website!

---

## 3. How to Add a New Book

1. **Upload the cover image** into `public/images/books/` (for example: `28-my-new-book.jpg`).
   - Tip: Export as JPEG around `1200–1400px` wide so illustrations look crisp on Retina screens without slowing down mobile phones.
2. **Copy `content/books/_TEMPLATE.md`** and name it `28-my-new-book.md`.
   - Note: `_TEMPLATE.md` starts with `_`, so the website builder skips it. Your new file should *not* start with `_`.
3. Fill in the fields:
   - `collection`: choose one of `"chitra-pustaka"`, `"shabdarahita"`, or `"makkale-rachisida"`.
   - `art_medium`: choose one of `"watercolor"`, `"warli"`, `"collage"`, `"textile"`, `"drawing"`, or `"accordion"`.
   - `cover`: `"images/books/28-my-new-book.jpg"`.
   - Note on quotes: if `size` has inches like `8"x8"`, write `"8\"x8\""` (with `\"`).
4. Commit and push to `main`. Your new book appears automatically in the gallery, search, filters, and gets its own shareable page!

---

## 4. Customizing Colors, Fonts & Frames (CSS Playground)

Open `src/styles/theme.css`. Right at the top inside `:root { ... }` are all the design tokens:

```css
:root {
  --bg-paper: #faf7f2;          /* Main page background */
  --bg-matte: #f2ece1;          /* Soft gallery matte around each book cover */
  --ink-primary: #1c1917;       /* Charcoal ink for headings & text */
  --accent-vermilion: #a82525;  /* Red accent from the logo */
}
```

Try experimenting with:
- `--bg-paper` & `--bg-matte`: Shift toward warm ivory (`#fdfbf7`), soft sage (`#eef2ec`), or stone gray (`#f4f4f1`).
- `.book-card__matte { aspect-ratio: 4 / 3; }`: Change `4 / 3` to `1 / 1` if you prefer square gallery frames.
- `--shadow-book`: Soften or deepen the drop shadow behind each physical book cover.

### Previewing Your Changes Locally
If you have Node.js installed on your computer:
```bash
npm run dev
```
Then open `http://127.0.0.1:4000/` in your browser. Every time you save a `.md` or `.css` file, the site rebuilds automatically—just refresh the browser!

---

## 5. Enabling Online Payments Later

Right now, the **Book Bag (`ಪುಸ್ತಕ ಚೀಲ`)** sends a clean formatted order to WhatsApp (`+91 6363 473 466`). When you are ready to accept direct online payments without a backend server:

### Option A: Direct UPI Link (Zero Commission, Instant)
In `content/site.json`, update the `"payment"` block:
```json
"payment": {
  "mode": "upi",
  "currency": "₹",
  "upi_id": "yourbusiness@okicici",
  "upi_name": "Yellara Pustaka"
}
```

### Option B: Razorpay Checkout (Cards, UPI, Netbanking)
In `content/site.json`, set:
```json
"payment": {
  "mode": "razorpay",
  "currency": "₹",
  "razorpay_key_id": "rzp_live_YOUR_PUBLIC_KEY"
}
```
*(Note: For full automated shipping/order verification with Razorpay, you can pair this with a Razorpay Payment Page link or a tiny serverless webhook later.)*
