#!/usr/bin/env node
/**
 * Yellara Pustaka Static Site Generator
 * -------------------------------------
 * Reads `content/site.json` and `content/books/*.md` (ignoring `_*.md`),
 * copies `public/` and `src/` assets, and generates static HTML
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
 * Render mutually exclusive Kannada / English inline spans.
 * Only one language is ever displayed at a time based on `html[data-lang]`.
 */
function bi(kn, en) {
  return `<span class="t-kn">${escapeHtml(kn)}</span><span class="t-en">${escapeHtml(en)}</span>`;
}

/**
 * Render mutually exclusive Kannada / English paragraph lists.
 */
function renderBiParagraphs(knList = [], enList = [], className = "") {
  const clsKn = className ? `${className} t-kn` : "t-kn";
  const clsEn = className ? `${className} t-en` : "t-en";
  const knHtml = knList.map((p) => `<p class="${clsKn}">${escapeHtml(p)}</p>`).join("\n");
  const enHtml = enList.map((p) => `<p class="${clsEn}">${escapeHtml(p)}</p>`).join("\n");
  return `${knHtml}\n${enHtml}`;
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
 * Render a single gallery book card HTML (strictly single-language display).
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
      <a href="${escapeHtml(book.url)}" class="book-card__frame" data-open-book="${escapeHtml(book.id)}" aria-label="${escapeHtml(book.title)}">
        <div class="book-card__matte">
          <img
            src="${escapeHtml(book.cover)}"
            alt="${escapeHtml(book.title)}"
            width="${book.cover_width}"
            height="${book.cover_height}"
            loading="lazy"
            decoding="async"
          />
        </div>
      </a>
      <div class="book-card__body">
        <div class="book-card__meta-top">
          <span class="book-card__collection-tag" style="--tag-accent: ${escapeHtml(book.collection_accent)}">
            ${bi(book.collection_kn, book.collection_en)}
          </span>
          <span class="book-card__size">${escapeHtml(book.size)}</span>
        </div>
        <h3 class="book-card__title">
          <a href="${escapeHtml(book.url)}" data-open-book="${escapeHtml(book.id)}">
            ${bi(book.title, book.title_en)}
          </a>
        </h3>
        <p class="book-card__author">
          ${bi(book.author, book.author_en)}
        </p>
        <div class="book-card__footer">
          <div class="book-card__price-wrap">
            <span class="book-card__style">${bi(book.art_style, book.art_style_en)}</span>
            <span class="book-card__price">${escapeHtml(currency)}${book.price}</span>
          </div>
          <div class="book-card__actions">
            <button type="button" class="btn-ghost-sm" data-open-book="${escapeHtml(book.id)}">
              ${bi("ಪುಸ್ತಕದ ವಿವರ ನೋಡಿ", "View Book Overview")}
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
        <span class="hero-mosaic__caption">${bi(book.title, book.title_en)}</span>
      </button>`
    )
    .join("");
}

/**
 * Render Tab 1: Founders section HTML.
 */
function renderFoundersSection(site, books) {
  const founders = site.founders;
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const photoDims = getJpegDimensions(path.join(PUBLIC_DIR, founders.photo));

  const peopleHtml = founders.people
    .map((person) => {
      const notableChips = (person.notable_books || [])
        .map((bookId) => bookMap.get(bookId))
        .filter(Boolean)
        .map(
          (b) => `
          <button type="button" class="founder-book-chip" data-open-book="${escapeHtml(b.id)}">
            ${bi(b.title, b.title_en)}
          </button>`
        )
        .join("");

      return `
        <article class="founder-card">
          <header class="founder-card__header">
            <h3 class="founder-card__name">${bi(person.name_kn, person.name_en)}</h3>
            <p class="founder-card__role">${bi(person.role_kn, person.role_en)}</p>
          </header>
          <div class="founder-card__bio">
            ${renderBiParagraphs(person.bio_kn, person.bio_en)}
          </div>
          ${
            notableChips
              ? `<div class="founder-card__books">
                  <span class="founder-card__books-label">${bi("ಕೆಲವು ಪುಸ್ತಕಗಳು:", "Selected books:")}</span>
                  <div class="founder-card__chips">${notableChips}</div>
                </div>`
              : ""
          }
        </article>`;
    })
    .join("\n");

  return `
    <div class="container">
      <div class="section-heading">
        <p class="eyebrow">${bi(founders.eyebrow_kn, founders.eyebrow_en)}</p>
        <h2 class="section-heading__title">${bi(founders.title_kn, founders.title_en)}</h2>
      </div>

      <div class="founders-layout">
        <figure class="founders-portrait">
          <button
            type="button"
            class="founders-portrait__frame"
            data-open-photo-gallery="founders"
            data-photo-index="0"
            aria-label="${escapeHtml(founders.photo_caption_kn)}"
          >
            <img
              src="${escapeHtml(founders.photo)}"
              alt="${escapeHtml(founders.photo_alt_kn)}"
              width="${photoDims.width}"
              height="${photoDims.height}"
              loading="lazy"
              decoding="async"
            />
          </button>
          <figcaption class="founders-portrait__caption">
            ${bi(founders.photo_caption_kn, founders.photo_caption_en)}
          </figcaption>
        </figure>

        <div class="founders-bios">
          ${peopleHtml}
        </div>
      </div>
    </div>`;
}

/**
 * Render all three collection sections with their book grids.
 */
function renderCatalogSections(site, books) {
  const currency = site.currency || "₹";
  return site.collections
    .map((col) => {
      const colBooks = books.filter((b) => b.collection === col.id);
      const cardsHtml = colBooks.map((b) => renderBookCard(b, currency)).join("\n");

      return `
      <section class="collection-section" id="collection-${escapeHtml(col.id)}" data-collection-section="${escapeHtml(col.id)}">
        <header class="collection-header" style="--section-accent: ${escapeHtml(col.accent)}">
          <div class="collection-header__text">
            <span class="collection-header__count">
              ${bi(`${colBooks.length} ಪುಸ್ತಕಗಳು`, `${colBooks.length} Books`)}
            </span>
            <h2 class="collection-header__title">${bi(col.name_kn, col.name_en)}</h2>
            <p class="collection-header__desc">${bi(col.description_kn, col.description_en)}</p>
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
 * Render a responsive editorial photo gallery grid for workshops / collaborations.
 */
function renderPhotoGallery(photos, galleryKey) {
  return photos
    .map((photo, idx) => {
      const dims = getJpegDimensions(path.join(PUBLIC_DIR, photo.src));
      const orientationClass = `photo-tile--${dims.orientation}`;
      return `
        <figure class="photo-tile ${orientationClass}">
          <button
            type="button"
            class="photo-tile__btn"
            data-open-photo-gallery="${escapeHtml(galleryKey)}"
            data-photo-index="${idx}"
            aria-label="${escapeHtml(photo.caption_kn)}"
          >
            <img
              src="${escapeHtml(photo.src)}"
              alt="${escapeHtml(photo.caption_kn)}"
              width="${dims.width}"
              height="${dims.height}"
              loading="lazy"
              decoding="async"
            />
          </button>
          <figcaption class="photo-tile__caption">
            ${bi(photo.caption_kn, photo.caption_en)}
          </figcaption>
        </figure>`;
    })
    .join("\n");
}

/**
 * Render Tab 3: Workshops & Collaborations section HTML.
 */
function renderWorkshopsSection(site) {
  const ws = site.workshops;
  const statsHtml = (ws.stats || [])
    .map(
      (st) => `
      <div class="stat-card">
        <span class="stat-card__value">${escapeHtml(st.value)}</span>
        <span class="stat-card__label">${bi(st.label_kn, st.label_en)}</span>
      </div>`
    )
    .join("\n");

  const workshopGalleryHtml = renderPhotoGallery(ws.workshop_photos || [], "workshops");
  const koppalGalleryHtml = renderPhotoGallery(ws.koppal_photos || [], "koppal");

  return `
    <div class="container">
      <div class="section-heading">
        <p class="eyebrow">${bi(ws.eyebrow_kn, ws.eyebrow_en)}</p>
        <h2 class="section-heading__title">${bi(ws.title_kn, ws.title_en)}</h2>
      </div>

      <div class="stats-strip">
        ${statsHtml}
      </div>

      <!-- Part 1: Children's Workshops -->
      <div class="workshop-block">
        <div class="editorial-prose">
          ${renderBiParagraphs(ws.overview_paragraphs_kn, ws.overview_paragraphs_en)}
        </div>

        <div class="gallery-block">
          <h3 class="gallery-block__title">
            ${bi(ws.workshop_gallery_title_kn, ws.workshop_gallery_title_en)}
          </h3>
          <div class="photo-grid photo-grid--workshops">
            ${workshopGalleryHtml}
          </div>
        </div>
      </div>

      <!-- Part 2: Koppal — Kalike, Tata Trusts Collaboration -->
      <div class="collaboration-feature">
        <div class="collaboration-feature__header">
          <p class="eyebrow">${bi(ws.koppal_eyebrow_kn, ws.koppal_eyebrow_en)}</p>
          <h3 class="collaboration-feature__title">
            ${bi(ws.koppal_title_kn, ws.koppal_title_en)}
          </h3>
        </div>

        <div class="editorial-prose">
          ${renderBiParagraphs(ws.koppal_paragraphs_kn, ws.koppal_paragraphs_en)}
        </div>

        <div class="collaboration-feature__cta">
          <button type="button" class="btn-primary" id="jump-children-books">
            ${bi("ಮಕ್ಕಳೇ ರಚಿಸಿದ ಪುಸ್ತಕಗಳ ಕ್ಯಾಟಲಾಗ್ ವೀಕ್ಷಿಸಿ →", "Browse Books Created by Children →")}
          </button>
          <a href="#contact" class="btn-outline">
            ${bi("ಕಾರ್ಯಾಗಾರಕ್ಕಾಗಿ ಸಂಪರ್ಕಿಸಿ", "Inquire About a Workshop")}
          </a>
        </div>

        <div class="gallery-block">
          <h4 class="gallery-block__title">
            ${bi(ws.koppal_gallery_title_kn, ws.koppal_gallery_title_en)}
          </h4>
          <div class="photo-grid photo-grid--koppal">
            ${koppalGalleryHtml}
          </div>
        </div>
      </div>
    </div>`;
}

/**
 * Render an individual standalone book detail page (`dist/books/<id>/index.html`).
 */
function renderBookDetailPage(bookTemplate, site, book, allBooks) {
  const currency = site.currency || "₹";
  const idx = allBooks.findIndex((b) => b.id === book.id);
  const prevBook = idx > 0 ? allBooks[idx - 1] : null;
  const nextBook = idx < allBooks.length - 1 ? allBooks[idx + 1] : null;
  const relatedBooks = allBooks
    .filter((b) => b.collection === book.collection && b.id !== book.id)
    .slice(0, 4);

  const prevLink = prevBook
    ? `<a class="book-pager__link" href="../../${escapeHtml(prevBook.url)}">← ${bi(prevBook.title, prevBook.title_en)}</a>`
    : `<span></span>`;
  const nextLink = nextBook
    ? `<a class="book-pager__link book-pager__link--next" href="../../${escapeHtml(nextBook.url)}">${bi(nextBook.title, nextBook.title_en)} →</a>`
    : `<span></span>`;

  const relatedHtml = relatedBooks
    .map(
      (rb) => `
      <a class="related-card" href="../../${escapeHtml(rb.url)}">
        <div class="related-card__matte">
          <img src="../../${escapeHtml(rb.cover)}" alt="${escapeHtml(rb.title)}" loading="lazy" />
        </div>
        <div class="related-card__info">
          <h4>${bi(rb.title, rb.title_en)}</h4>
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
  fs.writeFileSync(
    path.join(DIST_DIR, "books.json"),
    JSON.stringify({ site, totalBooks: books.length, books }, null, 2),
    "utf8"
  );

  // Build photo galleries index for client lightbox
  const photoGalleries = {
    founders: [
      {
        src: site.founders.photo,
        caption_kn: site.founders.photo_caption_kn,
        caption_en: site.founders.photo_caption_en,
      },
    ],
    workshops: site.workshops.workshop_photos || [],
    koppal: site.workshops.koppal_photos || [],
  };

  // Build index.html
  const indexTemplate = fs.readFileSync(path.join(TEMPLATES_DIR, "index.html"), "utf8");
  const collectionCounts = Object.fromEntries(
    site.collections.map((c) => [c.id, books.filter((b) => b.collection === c.id).length])
  );

  const welcomeParagraphsHtml = renderBiParagraphs(
    site.publisher.welcome_paragraphs_kn,
    site.publisher.welcome_paragraphs_en,
    "hero__intro"
  );

  const workshopInquiryKn = encodeURIComponent(
    "ನಮಸ್ಕಾರ ಎಲ್ಲರ ಪುಸ್ತಕ, ಮಕ್ಕಳ ಕಾರ್ಯಾಗಾರ / ಸಹಯೋಗದ ಕುರಿತು ಮಾತನಾಡಲು ಬಯಸುತ್ತೇನೆ."
  );
  const workshopInquiryEn = encodeURIComponent(
    "Hello Yellara Pustaka, I would like to inquire about organizing a children's workshop / collaboration."
  );
  const booksInquiryKn = encodeURIComponent(
    "ನಮಸ್ಕಾರ ಎಲ್ಲರ ಪುಸ್ತಕ, ನಿಮ್ಮ ಪುಸ್ತಕಗಳ ಬಗ್ಗೆ ವಿಚಾರಿಸಲು ಬಯಸುತ್ತೇನೆ."
  );
  const booksInquiryEn = encodeURIComponent(
    "Hello Yellara Pustaka, I would like to inquire about your books / library sets."
  );

  const indexHtml = applyTemplate(indexTemplate, {
    PUBLISHER_KN: escapeHtml(site.publisher.name_kn),
    PUBLISHER_EN: escapeHtml(site.publisher.name_en),
    TAGLINE_KN: escapeHtml(site.publisher.tagline_kn),
    TAGLINE_EN: escapeHtml(site.publisher.tagline_en),
    EYEBROW_KN: escapeHtml(site.publisher.eyebrow_kn),
    EYEBROW_EN: escapeHtml(site.publisher.eyebrow_en),
    WELCOME_PARAGRAPHS_HTML: welcomeParagraphsHtml,
    HERO_INTRO_EN_META: escapeHtml(site.publisher.welcome_paragraphs_en[0] || ""),
    HERO_MOSAIC_HTML: renderHeroMosaic(books),
    FOUNDERS_SECTION_HTML: renderFoundersSection(site, books),
    TOTAL_BOOKS: books.length,
    COUNT_CHITRA: collectionCounts["chitra-pustaka"] || 0,
    COUNT_SHABDARAHITA: collectionCounts["shabdarahita"] || 0,
    COUNT_MAKKALE: collectionCounts["makkale-rachisida"] || 0,
    CATALOG_SECTIONS_HTML: renderCatalogSections(site, books),
    WORKSHOPS_SECTION_HTML: renderWorkshopsSection(site),
    CONTACT_EYEBROW_KN: escapeHtml(site.contact.eyebrow_kn),
    CONTACT_EYEBROW_EN: escapeHtml(site.contact.eyebrow_en),
    CONTACT_TITLE_KN: escapeHtml(site.contact.title_kn),
    CONTACT_TITLE_EN: escapeHtml(site.contact.title_en),
    WORKSHOPS_CTA_TITLE_KN: escapeHtml(site.contact.workshops_cta_title_kn),
    WORKSHOPS_CTA_TITLE_EN: escapeHtml(site.contact.workshops_cta_title_en),
    WORKSHOPS_CTA_DESC_KN: escapeHtml(site.contact.workshops_cta_desc_kn),
    WORKSHOPS_CTA_DESC_EN: escapeHtml(site.contact.workshops_cta_desc_en),
    WORKSHOP_WA_URL_KN: `https://wa.me/${escapeHtml(site.contact.whatsapp_number)}?text=${workshopInquiryKn}`,
    WORKSHOP_WA_URL_EN: `https://wa.me/${escapeHtml(site.contact.whatsapp_number)}?text=${workshopInquiryEn}`,
    SCHOOLS_TITLE_KN: escapeHtml(site.contact.schools_title_kn),
    SCHOOLS_TITLE_EN: escapeHtml(site.contact.schools_title_en),
    SCHOOLS_DESC_KN: escapeHtml(site.contact.schools_desc_kn),
    SCHOOLS_DESC_EN: escapeHtml(site.contact.schools_desc_en),
    BOOKS_WA_URL_KN: `https://wa.me/${escapeHtml(site.contact.whatsapp_number)}?text=${booksInquiryKn}`,
    BOOKS_WA_URL_EN: `https://wa.me/${escapeHtml(site.contact.whatsapp_number)}?text=${booksInquiryEn}`,
    PHONE_DISPLAY: escapeHtml(site.contact.phone_display),
    PHONE_RAW: escapeHtml(site.contact.phone_raw),
    WHATSAPP_DISPLAY: escapeHtml(site.contact.whatsapp_display),
    WHATSAPP_NUMBER: escapeHtml(site.contact.whatsapp_number),
    INSTAGRAM_HANDLE: escapeHtml(site.contact.instagram_handle),
    INSTAGRAM_URL: escapeHtml(site.contact.instagram_url),
    LOCATION_KN: escapeHtml(site.contact.location_kn),
    LOCATION_EN: escapeHtml(site.contact.location_en),
    SITE_DATA_JSON: safeJsonForScript({ site, books, photoGalleries }),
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
