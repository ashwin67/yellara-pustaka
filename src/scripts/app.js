/**
 * Yellara Pustaka — Language Switcher, Gallery Filtering,
 * Clean Book Overview Modal, Photo Lightbox & Smooth Mobile Navigation
 */
(function () {
  const data = window.__SITE_DATA__;
  if (!data || !Array.isArray(data.books)) return;

  const { site, books, photoGalleries = {} } = data;
  const assetPrefix = window.__ASSET_PREFIX__ || "";
  const currency = site.currency || "₹";

  // --- Shared State ---
  let currentLang = document.documentElement.getAttribute("data-lang") === "en" ? "en" : "kn";
  let activeCollection = "all";
  let activeMedium = "all";
  let searchQuery = "";
  let currentModalBookId = null;
  let activePhotoGalleryKey = null;
  let activePhotoIndex = 0;

  // --- DOM Helpers ---
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function buildBookInquiryWhatsAppUrl(book) {
    const cleanNum = String(site.contact?.whatsapp_number || "").replace(/\D/g, "");
    const message =
      currentLang === "en"
        ? `Hello ${site.publisher.name_en}, I would like to know more about the book "${book.title_en}".`
        : `ನಮಸ್ಕಾರ ${site.publisher.name_kn}, ‘${book.title}’ ಪುಸ್ತಕದ ಬಗ್ಗೆ ವಿಚಾರಿಸಲು ಬಯಸುತ್ತೇನೆ.`;
    return `https://wa.me/${cleanNum}?text=${encodeURIComponent(message)}`;
  }

  // --- Single-Language Switcher (Kannada default, toggle to English) ---
  function applyLanguage(lang, persist = true) {
    currentLang = lang === "en" ? "en" : "kn";
    document.documentElement.setAttribute("data-lang", currentLang);
    document.documentElement.setAttribute("lang", currentLang);

    if (persist) {
      try {
        localStorage.setItem("yp_lang", currentLang);
      } catch (_err) {}
    }

    $$("[data-set-lang]").forEach((btn) => {
      const isSelected = btn.getAttribute("data-set-lang") === currentLang;
      btn.classList.toggle("is-active", isSelected);
      btn.setAttribute("aria-pressed", String(isSelected));
    });

    $$("[data-placeholder-kn][data-placeholder-en]").forEach((el) => {
      const nextPh = el.getAttribute(
        currentLang === "en" ? "data-placeholder-en" : "data-placeholder-kn"
      );
      if (nextPh !== null) el.setAttribute("placeholder", nextPh);
    });

    if (window.__CURRENT_BOOK__) {
      const b = window.__CURRENT_BOOK__;
      document.title =
        currentLang === "en"
          ? `${b.title_en} — ${site.publisher.name_en}`
          : `${b.title} — ${site.publisher.name_kn}`;
      const detailWaBtn = $("#detail-whatsapp-btn");
      if (detailWaBtn) {
        detailWaBtn.href = buildBookInquiryWhatsAppUrl(b);
      }
    } else {
      document.title =
        currentLang === "en"
          ? `${site.publisher.name_en} — ${site.publisher.tagline_en}`
          : `${site.publisher.name_kn} — ${site.publisher.tagline_kn}`;
    }

    applyFilters();
    if (currentModalBookId) {
      populateBookModal(currentModalBookId);
    }
    if (activePhotoGalleryKey) {
      renderPhotoModal();
    }
  }

  function initLanguageSwitcher() {
    $$("[data-set-lang]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextLang = btn.getAttribute("data-set-lang");
        if (nextLang && nextLang !== currentLang) {
          applyLanguage(nextLang, true);
        }
      });
    });

    applyLanguage(currentLang, false);
  }

  // --- Reliable In-Page Anchor Scroll (accounts cleanly for sticky header) ---
  function scrollToSectionById(id) {
    const target = document.getElementById(id);
    if (!target) return;
    const header = $(".site-header");
    const headerH = header ? header.getBoundingClientRect().height : 0;
    const top = target.getBoundingClientRect().top + window.scrollY - headerH - 8;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }

  function initAnchorNavigation() {
    document.addEventListener("click", (e) => {
      const link = e.target.closest('a[href^="#"]');
      if (!link) return;
      const hash = link.getAttribute("href");
      if (!hash || hash === "#" || hash.startsWith("#book=")) return;
      const targetId = hash.slice(1);
      if (!document.getElementById(targetId)) return;
      e.preventDefault();
      if (targetId === "top" || targetId === "welcome") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        scrollToSectionById(targetId);
      }
    });
  }

  // --- Active Nav Tab Highlighting on Scroll ---
  function initScrollSpy() {
    const sectionIds = ["welcome", "catalogue", "workshops", "founders", "contact"];
    const sections = sectionIds.map((id) => document.getElementById(id)).filter(Boolean);
    if (sections.length === 0 || typeof IntersectionObserver === "undefined") return;

    const setActiveNav = (activeId) => {
      $$("[data-nav-target]").forEach((link) => {
        link.classList.toggle("is-active", link.getAttribute("data-nav-target") === activeId);
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0) {
          setActiveNav(visible[0].target.id);
        }
      },
      {
        rootMargin: "-22% 0px -58% 0px",
        threshold: [0, 0.1, 0.25],
      }
    );

    sections.forEach((sec) => observer.observe(sec));
  }

  function updateBodyScrollLock() {
    const modalOpen = $("#book-modal") && !$("#book-modal").hidden;
    const photoOpen = $("#photo-modal") && !$("#photo-modal").hidden;
    document.body.style.overflow = modalOpen || photoOpen ? "hidden" : "";
  }

  // --- Gallery Filtering & Search ---
  function getMatchingBooks() {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((book) => {
      if (activeCollection !== "all" && book.collection !== activeCollection) return false;
      if (activeMedium !== "all" && book.art_medium !== activeMedium) return false;
      if (!q) return true;
      const haystack = [
        book.title,
        book.title_en,
        book.author,
        book.author_en,
        book.art_style,
        book.art_style_en,
        book.summary_en,
        book.description_md,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  function applyFilters() {
    const matches = new Set(getMatchingBooks().map((b) => b.id));
    let visibleTotal = 0;

    $$("[data-collection-section]").forEach((section) => {
      let visibleInCol = 0;
      $$(".book-card", section).forEach((card) => {
        const isVisible = matches.has(card.getAttribute("data-book-id"));
        card.hidden = !isVisible;
        if (isVisible) visibleInCol += 1;
      });
      section.hidden = visibleInCol === 0;
      visibleTotal += visibleInCol;
    });

    const isFiltered =
      activeCollection !== "all" || activeMedium !== "all" || searchQuery.trim() !== "";
    const statusEl = $("#catalog-status");
    const statusTextEl = $("#catalog-status-text");
    const emptyEl = $("#empty-state");

    if (statusEl && statusTextEl) {
      statusEl.hidden = !isFiltered || visibleTotal === 0;
      statusTextEl.textContent =
        currentLang === "en"
          ? `Showing ${visibleTotal} of ${books.length} books`
          : `ಒಟ್ಟು ${books.length} ಪುಸ್ತಕಗಳಲ್ಲಿ ${visibleTotal} ಪುಸ್ತಕಗಳು ಕಾಣಿಸುತ್ತಿವೆ`;
    }
    if (emptyEl) {
      emptyEl.hidden = visibleTotal > 0;
    }

    // Highlight mobile medium toggle when a medium filter is active
    const medToggle = $("#medium-toggle-btn");
    if (medToggle) {
      medToggle.classList.toggle("has-filter", activeMedium !== "all");
    }
  }

  function selectCollectionFilter(collectionId) {
    activeCollection = collectionId;
    $$("[data-filter-collection]").forEach((tab) => {
      const active = tab.getAttribute("data-filter-collection") === collectionId;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    applyFilters();
  }

  function resetFilters() {
    activeCollection = "all";
    activeMedium = "all";
    searchQuery = "";

    $$("[data-filter-collection]").forEach((tab) => {
      const active = tab.getAttribute("data-filter-collection") === "all";
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    $$("[data-filter-medium]").forEach((pill) => {
      pill.classList.toggle("is-active", pill.getAttribute("data-filter-medium") === "all");
    });
    const searchInput = $("#catalog-search");
    if (searchInput) searchInput.value = "";
    applyFilters();
  }

  function initFilters() {
    $$("[data-filter-collection]").forEach((tab) => {
      tab.addEventListener("click", () => {
        selectCollectionFilter(tab.getAttribute("data-filter-collection"));
      });
    });

    $$("[data-filter-medium]").forEach((pill) => {
      pill.addEventListener("click", () => {
        activeMedium = pill.getAttribute("data-filter-medium");
        $$("[data-filter-medium]").forEach((p) => p.classList.toggle("is-active", p === pill));
        applyFilters();
      });
    });

    // Mobile medium filter drawer toggle
    const mediumToggle = $("#medium-toggle-btn");
    const mediumPills = $("#medium-pills");
    if (mediumToggle && mediumPills) {
      mediumToggle.addEventListener("click", () => {
        const expanded = mediumPills.classList.toggle("is-open");
        mediumToggle.setAttribute("aria-expanded", String(expanded));
      });
    }

    $("#catalog-search")?.addEventListener("input", (e) => {
      searchQuery = e.target.value;
      applyFilters();
    });

    $("#reset-filters")?.addEventListener("click", resetFilters);
    $("#empty-reset")?.addEventListener("click", resetFilters);

    // Jump from Koppal Collaboration CTA directly to Children's Books in Catalogue
    $("#jump-children-books")?.addEventListener("click", () => {
      activeMedium = "all";
      searchQuery = "";
      $$("[data-filter-medium]").forEach((p) => {
        p.classList.toggle("is-active", p.getAttribute("data-filter-medium") === "all");
      });
      const searchInput = $("#catalog-search");
      if (searchInput) searchInput.value = "";
      selectCollectionFilter("makkale-rachisida");
      scrollToSectionById("catalogue");
    });
  }

  // --- Clean Book Overview Modal ---
  function populateBookModal(bookId) {
    const book = books.find((b) => b.id === bookId);
    if (!book) return;

    const coverEl = $("#modal-cover");
    coverEl.src = `${assetPrefix}${book.cover}`;
    coverEl.alt = currentLang === "en" ? book.title_en : book.title;

    const colEl = $("#modal-collection");
    colEl.textContent = currentLang === "en" ? book.collection_en : book.collection_kn;
    colEl.style.setProperty("--tag-accent", book.collection_accent);

    $("#modal-title").textContent = currentLang === "en" ? book.title_en : book.title;
    $("#modal-author").textContent = currentLang === "en" ? book.author_en : book.author;
    $("#modal-description").innerHTML = book.description_html;
    $("#modal-summary-en").textContent = book.summary_en;
    $("#modal-art-style").textContent = currentLang === "en" ? book.art_style_en : book.art_style;
    $("#modal-size").textContent = currentLang === "en" ? book.size_en : book.size_kn;
    $("#modal-price").textContent = `${currency}${book.price}`;

    const waLink = $("#modal-whatsapp-inquiry");
    if (waLink) waLink.href = buildBookInquiryWhatsAppUrl(book);
    $("#modal-permalink").href = book.url;
  }

  function openBookModal(bookId) {
    const modal = $("#book-modal");
    const book = books.find((b) => b.id === bookId);
    if (!modal || !book) return;

    currentModalBookId = book.id;
    populateBookModal(book.id);

    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    const dialog = $(".modal-dialog", modal);
    if (dialog) dialog.scrollTop = 0;

    updateBodyScrollLock();
    if (history.replaceState) {
      history.replaceState(null, "", `#book=${book.id}`);
    }
  }

  function closeBookModal() {
    const modal = $("#book-modal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    currentModalBookId = null;
    updateBodyScrollLock();
    if (history.replaceState && window.location.hash.startsWith("#book=")) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }

  function stepModalBook(direction) {
    if (!currentModalBookId) return;
    const pool = getMatchingBooks();
    const list = pool.length > 0 ? pool : books;
    const idx = list.findIndex((b) => b.id === currentModalBookId);
    const nextIdx = (idx + direction + list.length) % list.length;
    openBookModal(list[nextIdx].id);
  }

  // --- Photo Gallery Lightbox (Founders & Workshops) ---
  function renderPhotoModal() {
    const photos = photoGalleries[activePhotoGalleryKey];
    if (!Array.isArray(photos) || photos.length === 0) return;

    const item = photos[activePhotoIndex];
    const imgEl = $("#photo-modal-img");
    const capEl = $("#photo-modal-caption");
    const counterEl = $("#photo-modal-counter");
    const prevBtn = $("#photo-modal-prev");
    const nextBtn = $("#photo-modal-next");

    const caption = currentLang === "en" ? item.caption_en : item.caption_kn;
    imgEl.src = `${assetPrefix}${item.src}`;
    imgEl.alt = caption;
    capEl.textContent = caption;
    counterEl.textContent = photos.length > 1 ? `${activePhotoIndex + 1} / ${photos.length}` : "";

    const showArrows = photos.length > 1;
    if (prevBtn) prevBtn.hidden = !showArrows;
    if (nextBtn) nextBtn.hidden = !showArrows;
  }

  function openPhotoModal(galleryKey, index) {
    const modal = $("#photo-modal");
    const photos = photoGalleries[galleryKey];
    if (!modal || !Array.isArray(photos) || photos.length === 0) return;

    activePhotoGalleryKey = galleryKey;
    activePhotoIndex = Math.max(0, Math.min(index, photos.length - 1));
    renderPhotoModal();

    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    updateBodyScrollLock();
  }

  function closePhotoModal() {
    const modal = $("#photo-modal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    activePhotoGalleryKey = null;
    updateBodyScrollLock();
  }

  function stepPhotoModal(direction) {
    if (!activePhotoGalleryKey) return;
    const photos = photoGalleries[activePhotoGalleryKey];
    if (!Array.isArray(photos) || photos.length <= 1) return;
    activePhotoIndex = (activePhotoIndex + direction + photos.length) % photos.length;
    renderPhotoModal();
  }

  function initModals() {
    const modal = $("#book-modal");
    if (modal) {
      document.addEventListener("click", (e) => {
        const trigger = e.target.closest("[data-open-book]");
        if (!trigger) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
        e.preventDefault();
        openBookModal(trigger.getAttribute("data-open-book"));
      });

      $("#modal-close")?.addEventListener("click", closeBookModal);
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeBookModal();
      });

      $("#modal-prev")?.addEventListener("click", () => stepModalBook(-1));
      $("#modal-next")?.addEventListener("click", () => stepModalBook(1));
    }

    const photoModal = $("#photo-modal");
    if (photoModal) {
      document.addEventListener("click", (e) => {
        const trigger = e.target.closest("[data-open-photo-gallery]");
        if (!trigger) return;
        const galleryKey = trigger.getAttribute("data-open-photo-gallery");
        const index = Number(trigger.getAttribute("data-photo-index") || 0);
        openPhotoModal(galleryKey, index);
      });

      $("#photo-modal-close")?.addEventListener("click", closePhotoModal);
      photoModal.addEventListener("click", (e) => {
        if (e.target === photoModal) closePhotoModal();
      });
      $("#photo-modal-prev")?.addEventListener("click", () => stepPhotoModal(-1));
      $("#photo-modal-next")?.addEventListener("click", () => stepPhotoModal(1));
    }

    if (window.__CURRENT_BOOK__) {
      const waBtn = $("#detail-whatsapp-btn");
      if (waBtn) {
        waBtn.href = buildBookInquiryWhatsAppUrl(window.__CURRENT_BOOK__);
      }
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closePhotoModal();
        closeBookModal();
      } else if (activePhotoGalleryKey && e.key === "ArrowLeft") {
        stepPhotoModal(-1);
      } else if (activePhotoGalleryKey && e.key === "ArrowRight") {
        stepPhotoModal(1);
      } else if (currentModalBookId && e.key === "ArrowLeft") {
        stepModalBook(-1);
      } else if (currentModalBookId && e.key === "ArrowRight") {
        stepModalBook(1);
      }
    });

    if (window.location.hash.startsWith("#book=")) {
      const id = window.location.hash.slice("#book=".length);
      openBookModal(id);
    }
  }

  // --- Boot ---
  initLanguageSwitcher();
  initAnchorNavigation();
  initScrollSpy();
  initFilters();
  initModals();
})();
