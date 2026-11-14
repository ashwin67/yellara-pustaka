#!/usr/bin/env node
/**
 * Yellara Pustaka Static Site Generator
 * -------------------------------------
 * Reads `content/site.json` and `content/books/*.md` (ignoring `_*.md`),
 * optimizes/copies `public/` and `src/` assets, and generates static HTML
 * into `dist/` ready for GitHub Pages.
 *
 * Zero external dependencies — runs on plain Node.js (>=18).
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const CONTENT_DIR = path.join(ROOT, "content");
const BOOKS_DIR = path.join(CONTENT_DIR, "books");
const SITE_JSON_PATH = path.join(CONTENT_DIR, "site.json");
const PUBLIC_DIR = path.join(ROOT, "public");
const SRC_DIR = path.join(ROOT, "src");
const TEMPLATES_DIR = path.join(SRC_DIR, "templates");
const DIST_DIR = path.join(ROOT, "dist");

/**
 * Escape HTML special characters to prevent markup injection.
 */
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Safely serialize JSON for inline <script> embedding.
 */
function safeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

/**
 * Parse a simple YAML frontmatter block + Markdown body.
 */
function parseMarkdownFile(rawContent, fileName) {
  const normalized = rawContent.replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    throw new Error(`Invalid frontmatter in ${fileName}. Expected --- ... --- block.`);
  }

  const [, frontmatterRaw, bodyRaw] = match;
  const data = {};

  for (const rawLine of frontmatterRaw.split("\n")) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const colonIndex = trimmed.indexOf(":");
    if (colonIndex === -1) continue;

    const key = trimmed.slice(0, colonIndex).trim();
    let val = trimmed.slice(colonIndex + 1).trim();

    // Strip inline comment outside quotes
    if (!val.startsWith('"') && !val.startsWith("'")) {
      const commentIdx = val.indexOf(" #");
      if (commentIdx !== -1) {
        val = val.slice(0, commentIdx).trim();
      }
    }

    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val
        .slice(1, -1)
        .replace(/\\"/g, '"')
        .replace(/\\'/g, "'")
        .replace(/\\\\/g, "\\");
    } else if (val === "true") {
      val = true;
    } else if (val === "false") {
      val = false;
    } else if (/^-?\d+(\.\d+)?$/.test(val)) {
      val = Number(val);
    }

    data[key] = val;
  }

  return { data, body: bodyRaw.trim() };
}

/**
 * Convert simple Markdown (headings, paragraphs, lists, blockquotes, bold, italic) to HTML.
 */
function markdownToHtml(md) {
  if (!md) return "";

  const formatInline = (text) => {
    let out = escapeHtml(text);
    out = out.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/\*(.+?)\*/g, "<em>$1</em>");
    out = out.replace(/`(.+?)`/g, "<code>$1</code>");
    return out;
  };

  const blocks = md.split(/\n{2,}/);
  const htmlParts = [];

  for (const rawBlock of blocks) {
    const block = rawBlock.trim();
    if (!block) continue;

    if (block.startsWith("### ")) {
      htmlParts.push(`<h4>${formatInline(block.slice(4))}</h4>`);
    } else if (block.startsWith("## ")) {
      htmlParts.push(`<h3>${formatInline(block.slice(3))}</h3>`);
    } else if (block.startsWith("# ")) {
      htmlParts.push(`<h2>${formatInline(block.slice(2))}</h2>`);
    } else if (block.startsWith("> ")) {
      const quoteText = block
        .split("\n")
        .map((l) => l.replace(/^>\s?/, ""))
        .join(" ");
      htmlParts.push(`<blockquote><p>${formatInline(quoteText)}</p></blockquote>`);
    } else if (block.split("\n").every((l) => /^[-*]\s+/.test(l.trim()))) {
      const items = block
        .split("\n")
        .map((l) => `<li>${formatInline(l.trim().replace(/^[-*]\s+/, ""))}</li>`)
        .join("");
      htmlParts.push(`<ul>${items}</ul>`);
    } else {
      const joined = block.split("\n").map((l) => l.trim()).join(" ");
      htmlParts.push(`<p>${formatInline(joined)}</p>`);
    }
  }

  return htmlParts.join("\n");
}

/**
 * Read width & height from a JPEG file buffer without external packages.
 */
function getJpegDimensions(filePath) {
  if (!fs.existsSync(filePath)) {
    return { width: 1000, height: 1000, orientation: "square" };
  }
  const buf = fs.readFileSync(filePath);
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return { width: 1000, height: 1000, orientation: "square" };
  }

  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && offset + 8 < buf.length) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      const ratio = width / height;
      let orientation = "square";
      if (ratio > 1.08) orientation = "landscape";
      else if (ratio < 0.92) orientation = "portrait";
      return { width, height, orientation };
    }
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
    } else {
      const segLen = buf.readUInt16BE(offset + 2);
      if (segLen < 2) break;
      offset += 2 + segLen;
    }
  }
  return { width: 1000, height: 1000, orientation: "square" };
}

/**
 * Recursively copy directory contents.
 */
function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * Replace `{{TOKEN}}` placeholders in a template string.
 */
function applyTemplate(template, tokens) {
  let out = template;
  for (const [key, value] of Object.entries(tokens)) {
    out = out.split(`{{${key}}}`).join(String(value ?? ""));
  }
  return out;
}

/**
 * Load and validate all book Markdown files + site config.
 */
function loadCatalog() {
  const site = JSON.parse(fs.readFileSync(SITE_JSON_PATH, "utf8"));
  const collectionMap = new Map(site.collections.map((c) => [c.id, c]));

  const files = fs
    .readdirSync(BOOKS_DIR)
    .filter((f) => f.endsWith(".md") && !f.startsWith("_"))
    .sort();

  const books = files.map((fileName) => {
    const filePath = path.join(BOOKS_DIR, fileName);
    const raw = fs.readFileSync(filePath, "utf8");
    const { data, body } = parseMarkdownFile(raw, fileName);

    const id = data.id || fileName.replace(/\.md$/, "");
    const coverRel = String(data.cover || `images/books/${id}.jpg`).replace(/^\/+/, "");
    const coverAbs = path.join(PUBLIC_DIR, coverRel);
    const dims = getJpegDimensions(coverAbs);
    const collection = collectionMap.get(data.collection) || site.collections[0];

    return {
      id,
      slug: id,
      order: Number(data.order ?? 999),
      catalog_number: Number(data.catalog_number ?? data.order ?? 0),
      title: String(data.title || ""),
      title_en: String(data.title_en || ""),
      collection: collection.id,
      collection_kn: collection.name_kn,
      collection_en: collection.name_en,
      collection_accent: collection.accent,
      author: String(data.author || ""),
      author_en: String(data.author_en || ""),
      art_style: String(data.art_style || ""),
      art_style_en: String(data.art_style_en || ""),
      art_medium: String(data.art_medium || "watercolor"),
      size: String(data.size || ""),
      price: Number(data.price || 0),
      cover: coverRel,
      cover_width: dims.width,
      cover_height: dims.height,
      orientation: dims.orientation,
      featured: Boolean(data.featured),
      summary_en: String(data.summary_en || ""),
      description_md: body,
      description_html: markdownToHtml(body),
      url: `books/${id}/index.html`,
    };
  });

  books.sort((a, b) => a.order - b.order);
  return { site, books, collectionMap };
}

/**
 * Render a single gallery book card HTML for static pre-rendering.
 */
function renderBookCard(book, currency) {
  return `
    <article
      class="book-card"
      data-book-id="${escapeHtml(book.id)}"
      data-collection="${escapeHtml(book.collection)}"
      data-medium="${escapeHtml(book.art_medium)}"
      data-orientation="${escapeHtml(book.orientation)}"
    >
      <a href="${escapeHtml(book.url)}" class="book-card__frame" data-open-book="${escapeHtml(book.id)}" aria-label="${escapeHtml(book.title)} — ${escapeHtml(book.title_en)}">
        <div class="book-card__matte">
          <img
            src="${escapeHtml(book.cover)}"
            alt="${escapeHtml(book.title)} (${escapeHtml(book.title_en)})"
            width="${book.cover_width}"
            height="${book.cover_height}"
            loading="lazy"
            decoding="async"
          />
        </div>
      </a>
      <div class="book-card__body">
        <div class="book-card__meta-top">
          <span class="book-card__collection-tag" style="--tag-accent: ${escapeHtml(book.collection_accent)}">${escapeHtml(book.collection_kn)}</span>
          <span class="book-card__size">${escapeHtml(book.size)}</span>
        </div>
        <h3 class="book-card__title">
          <a href="${escapeHtml(book.url)}" data-open-book="${escapeHtml(book.id)}">${escapeHtml(book.title)}</a>
        </h3>
        <p class="book-card__title-en en-text">${escapeHtml(book.title_en)}</p>
        <p class="book-card__author">
          <span>${escapeHtml(book.author)}</span>
          <span class="en-text"> · ${escapeHtml(book.author_en)}</span>
        </p>
        <div class="book-card__footer">
          <div class="book-card__price-wrap">
            <span class="book-card__style">${escapeHtml(book.art_style)}</span>
            <span class="book-card__price">${escapeHtml(currency)}${book.price}</span>
          </div>
          <div class="book-card__actions">
            <button type="button" class="btn-ghost-sm" data-open-book="${escapeHtml(book.id)}">
              <span>ನೋಡಿ</span>
              <span class="en-text">/ View</span>
            </button>
            <button type="button" class="btn-add-sm" data-add-bag="${escapeHtml(book.id)}">
              <span>+ ಚೀಲಕ್ಕೆ</span>
              <span class="en-text">/ Add</span>
            </button>
          </div>
        </div>
      </div>
    </article>`;
}

/**
 * Render the Hero art-table mosaic featuring iconic covers from all 3 collections.
 */
function renderHeroMosaic(books) {
  const preferredIds = [
    "08-tomato-fish",
    "18-hedarida-jenu",
    "07-nodi-nede",
    "11-hunja",
    "27-pretty",
  ];
  const picks = preferredIds
    .map((id) => books.find((b) => b.id === id))
    .filter(Boolean);

  return picks
    .map(
      (book, idx) => `
      <button type="button" class="hero-mosaic__item hero-mosaic__item--${idx + 1}" data-open-book="${escapeHtml(book.id)}" aria-label="${escapeHtml(book.title)}">
        <img src="${escapeHtml(book.cover)}" alt="${escapeHtml(book.title)}" loading="eager" />
        <span class="hero-mosaic__caption">${escapeHtml(book.title)}</span>
      </button>`
    )
    .join("");
}

/**
 * Render all three collection sections with their book grids.
 */
function renderCatalogSections(site, books) {
  const currency = site.payment.currency || "₹";
  return site.collections
    .map((col) => {
      const colBooks = books.filter((b) => b.collection === col.id);
      const cardsHtml = colBooks.map((b) => renderBookCard(b, currency)).join("\n");
      const setTotal = colBooks.reduce((sum, b) => sum + b.price, 0);

      return `
      <section class="collection-section" id="collection-${escapeHtml(col.id)}" data-collection-section="${escapeHtml(col.id)}">
        <header class="collection-header" style="--section-accent: ${escapeHtml(col.accent)}">
          <div class="collection-header__text">
            <span class="collection-header__count">${colBooks.length} ಪುಸ್ತಕಗಳು <span class="en-text">· ${colBooks.length} Books</span></span>
            <h2 class="collection-header__title">${escapeHtml(col.name_kn)}</h2>
            <p class="collection-header__subtitle en-text">${escapeHtml(col.name_en)}</p>
            <p class="collection-header__desc">${escapeHtml(col.description_kn)}</p>
            <p class="collection-header__desc-en en-text">${escapeHtml(col.description_en)}</p>
          </div>
          <div class="collection-header__action">
            <button type="button" class="btn-outline" data-add-collection="${escapeHtml(col.id)}">
              <span>ಈ ವಿಭಾಗದ ಎಲ್ಲಾ ಪುಸ್ತಕಗಳನ್ನು ಸೇರಿಸಿ</span>
              <span class="en-text">Add Set (${escapeHtml(currency)}${setTotal})</span>
            </button>
          </div>
        </header>
        <div class="books-grid">
          ${cardsHtml}
        </div>
      </section>`;
    })
    .join("\n");
}

/**
 * Render an individual standalone book detail page (`dist/books/<id>/index.html`).
 */
function renderBookDetailPage(bookTemplate, site, book, allBooks) {
  const currency = site.payment.currency || "₹";
  const idx = allBooks.findIndex((b) => b.id === book.id);
  const prevBook = idx > 0 ? allBooks[idx - 1] : null;
  const nextBook = idx < allBooks.length - 1 ? allBooks[idx + 1] : null;
  const relatedBooks = allBooks
    .filter((b) => b.collection === book.collection && b.id !== book.id)
    .slice(0, 4);

  const prevLink = prevBook
    ? `<a class="book-pager__link" href="../../${escapeHtml(prevBook.url)}">← ${escapeHtml(prevBook.title)} <span class="en-text">(${escapeHtml(prevBook.title_en)})</span></a>`
    : `<span></span>`;
  const nextLink = nextBook
    ? `<a class="book-pager__link book-pager__link--next" href="../../${escapeHtml(nextBook.url)}">${escapeHtml(nextBook.title)} <span class="en-text">(${escapeHtml(nextBook.title_en)})</span> →</a>`
    : `<span></span>`;

  const relatedHtml = relatedBooks
    .map(
      (rb) => `
      <a class="related-card" href="../../${escapeHtml(rb.url)}">
        <div class="related-card__matte">
          <img src="../../${escapeHtml(rb.cover)}" alt="${escapeHtml(rb.title)}" loading="lazy" />
        </div>
        <div class="related-card__info">
          <h4>${escapeHtml(rb.title)}</h4>
          <p class="en-text">${escapeHtml(rb.title_en)}</p>
          <span>${escapeHtml(currency)}${rb.price}</span>
        </div>
      </a>`
    )
    .join("");

  return applyTemplate(bookTemplate, {
    PUBLISHER_KN: escapeHtml(site.publisher.name_kn),
    PUBLISHER_EN: escapeHtml(site.publisher.name_en),
    BOOK_ID: escapeHtml(book.id),
    BOOK_TITLE: escapeHtml(book.title),
    BOOK_TITLE_EN: escapeHtml(book.title_en),
    BOOK_AUTHOR: escapeHtml(book.author),
    BOOK_AUTHOR_EN: escapeHtml(book.author_en),
    BOOK_COLLECTION_KN: escapeHtml(book.collection_kn),
    BOOK_COLLECTION_EN: escapeHtml(book.collection_en),
    BOOK_COLLECTION_ACCENT: escapeHtml(book.collection_accent),
    BOOK_ART_STYLE: escapeHtml(book.art_style),
    BOOK_ART_STYLE_EN: escapeHtml(book.art_style_en),
    BOOK_SIZE: escapeHtml(book.size),
    BOOK_PRICE: `${escapeHtml(currency)}${book.price}`,
    BOOK_COVER: `../../${escapeHtml(book.cover)}`,
    BOOK_COVER_WIDTH: book.cover_width,
    BOOK_COVER_HEIGHT: book.cover_height,
    BOOK_DESCRIPTION_HTML: book.description_html,
    BOOK_SUMMARY_EN: escapeHtml(book.summary_en),
    BOOK_PREV_LINK: prevLink,
    BOOK_NEXT_LINK: nextLink,
    RELATED_BOOKS_HTML: relatedHtml,
    WHATSAPP_NUMBER: escapeHtml(site.contact.whatsapp_number),
    WHATSAPP_DISPLAY: escapeHtml(site.contact.whatsapp_display),
    PHONE_RAW: escapeHtml(site.contact.phone_raw),
    PHONE_DISPLAY: escapeHtml(site.contact.phone_display),
    INSTAGRAM_HANDLE: escapeHtml(site.contact.instagram_handle),
    INSTAGRAM_URL: escapeHtml(site.contact.instagram_url),
    SITE_DATA_JSON: safeJsonForScript({ site, books: allBooks }),
    CURRENT_BOOK_JSON: safeJsonForScript(book),
  });
}

function build() {
  const startMs = Date.now();
  const { site, books } = loadCatalog();

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  // Copy static assets, CSS, and JS
  copyDir(PUBLIC_DIR, DIST_DIR);
  copyDir(path.join(SRC_DIR, "styles"), path.join(DIST_DIR, "styles"));
  copyDir(path.join(SRC_DIR, "scripts"), path.join(DIST_DIR, "scripts"));

  // Prevent GitHub Pages Jekyll interference
  fs.writeFileSync(path.join(DIST_DIR, ".nojekyll"), "");

  // Write JSON catalog
  const totalCatalogPrice = books.reduce((sum, b) => sum + b.price, 0);
  fs.writeFileSync(
    path.join(DIST_DIR, "books.json"),
    JSON.stringify({ site, totalBooks: books.length, totalPrice: totalCatalogPrice, books }, null, 2),
    "utf8"
  );

  // Build index.html
  const indexTemplate = fs.readFileSync(path.join(TEMPLATES_DIR, "index.html"), "utf8");
  const collectionCounts = Object.fromEntries(
    site.collections.map((c) => [c.id, books.filter((b) => b.collection === c.id).length])
  );

  const aboutParagraphsKn = site.publisher.about_paragraphs_kn
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join("\n");
  const aboutParagraphsEn = site.publisher.about_paragraphs_en
    .map((p) => `<p class="en-text">${escapeHtml(p)}</p>`)
    .join("\n");

  const indexHtml = applyTemplate(indexTemplate, {
    PUBLISHER_KN: escapeHtml(site.publisher.name_kn),
    PUBLISHER_EN: escapeHtml(site.publisher.name_en),
    TAGLINE_KN: escapeHtml(site.publisher.tagline_kn),
    TAGLINE_EN: escapeHtml(site.publisher.tagline_en),
    HERO_TITLE_KN: escapeHtml(site.publisher.hero_title_kn),
    HERO_TITLE_EN: escapeHtml(site.publisher.hero_title_en),
    HERO_INTRO_KN: escapeHtml(site.publisher.hero_intro_kn),
    HERO_INTRO_EN: escapeHtml(site.publisher.hero_intro_en),
    HERO_MOSAIC_HTML: renderHeroMosaic(books),
    TOTAL_BOOKS: books.length,
    TOTAL_PRICE: `${escapeHtml(site.payment.currency || "₹")}${totalCatalogPrice}`,
    COUNT_CHITRA: collectionCounts["chitra-pustaka"] || 0,
    COUNT_SHABDARAHITA: collectionCounts["shabdarahita"] || 0,
    COUNT_MAKKALE: collectionCounts["makkale-rachisida"] || 0,
    CATALOG_SECTIONS_HTML: renderCatalogSections(site, books),
    ABOUT_TITLE_KN: escapeHtml(site.publisher.about_title_kn),
    ABOUT_TITLE_EN: escapeHtml(site.publisher.about_title_en),
    ABOUT_PARAGRAPHS_KN: aboutParagraphsKn,
    ABOUT_PARAGRAPHS_EN: aboutParagraphsEn,
    PAYMENT_NOTE_KN: escapeHtml(site.payment.note_kn),
    PAYMENT_NOTE_EN: escapeHtml(site.payment.note_en),
    PHONE_DISPLAY: escapeHtml(site.contact.phone_display),
    PHONE_RAW: escapeHtml(site.contact.phone_raw),
    WHATSAPP_DISPLAY: escapeHtml(site.contact.whatsapp_display),
    WHATSAPP_NUMBER: escapeHtml(site.contact.whatsapp_number),
    INSTAGRAM_HANDLE: escapeHtml(site.contact.instagram_handle),
    INSTAGRAM_URL: escapeHtml(site.contact.instagram_url),
    LOCATION_KN: escapeHtml(site.contact.location_kn),
    LOCATION_EN: escapeHtml(site.contact.location_en),
    SITE_DATA_JSON: safeJsonForScript({ site, books }),
  });

  fs.writeFileSync(path.join(DIST_DIR, "index.html"), indexHtml, "utf8");

  // Build individual book detail pages
  const bookTemplate = fs.readFileSync(path.join(TEMPLATES_DIR, "book.html"), "utf8");
  for (const book of books) {
    const bookOutDir = path.join(DIST_DIR, "books", book.id);
    fs.mkdirSync(bookOutDir, { recursive: true });
    const html = renderBookDetailPage(bookTemplate, site, book, books);
    fs.writeFileSync(path.join(bookOutDir, "index.html"), html, "utf8");
  }

  const elapsed = Date.now() - startMs;
  console.log(`Built ${books.length} books into dist/ in ${elapsed}ms.`);
  return { count: books.length, elapsed };
}

if (require.main === module) {
  build();
}

module.exports = { build, loadCatalog };
