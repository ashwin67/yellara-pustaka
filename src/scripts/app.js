/**
 * Yellara Pustaka — Gallery Interactions, Filtering, Lightbox & Bag Drawer
 */
(function () {
  const data = window.__SITE_DATA__;
  if (!data || !Array.isArray(data.books)) return;

  const { site, books } = data;
  const assetPrefix = window.__ASSET_PREFIX__ || "";
  const currency = site.payment?.currency || "₹";
  const Checkout = window.YellaraCheckout;

  // --- Shared State ---
  let bagEntries = Checkout.loadBag();
  let activeCollection = "all";
  let activeMedium = "all";
  let searchQuery = "";
  let currentModalBookId = null;

  // --- DOM Helpers ---
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.hidden = true;
    }, 2600);
  }

  // --- Language Toggle (Kannada + EN vs Kannada Only) ---
  function initLanguageToggle() {
    const btn = $("#lang-toggle");
    if (!btn) return;

    const saved = localStorage.getItem("yp_lang_mode") || "bilingual";
    const applyMode = (mode) => {
      const knOnly = mode === "kn";
      document.body.classList.toggle("kn-only", knOnly);
      btn.setAttribute("aria-pressed", String(knOnly));
      const label = btn.querySelector(".lang-toggle__label");
      if (label) {
        label.textContent = knOnly ? "ಕನ್ನಡ ಮಾತ್ರ" : "ಕನ್ನಡ + EN";
      }
      localStorage.setItem("yp_lang_mode", mode);
    };

    applyMode(saved);
    btn.addEventListener("click", () => {
      const next = document.body.classList.contains("kn-only") ? "bilingual" : "kn";
      applyMode(next);
    });
  }

  // --- Book Bag Drawer Management ---
  function addToBag(bookIds, openDrawerAfter = false) {
    const ids = Array.isArray(bookIds) ? bookIds : [bookIds];
    let addedCount = 0;

    for (const id of ids) {
      if (!books.some((b) => b.id === id)) continue;
      const existing = bagEntries.find((e) => e.id === id);
      if (existing) {
        existing.qty += 1;
      } else {
        bagEntries.push({ id, qty: 1 });
      }
      addedCount += 1;
    }

    if (addedCount > 0) {
      Checkout.saveBag(bagEntries);
      renderBag();
      if (addedCount === 1) {
        const book = books.find((b) => b.id === ids[0]);
        showToast(`‘${book.title}’ ಪುಸ್ತಕ ಚೀಲಕ್ಕೆ ಸೇರಿಸಲಾಗಿದೆ`);
      } else {
        showToast(`${addedCount} ಪುಸ್ತಕಗಳನ್ನು ಚೀಲಕ್ಕೆ ಸೇರಿಸಲಾಗಿದೆ`);
      }
      if (openDrawerAfter) openBagDrawer();
    }
  }

  function updateQty(bookId, delta) {
    const existing = bagEntries.find((e) => e.id === bookId);
    if (!existing) return;
    existing.qty += delta;
    if (existing.qty <= 0) {
      bagEntries = bagEntries.filter((e) => e.id !== bookId);
    }
    Checkout.saveBag(bagEntries);
    renderBag();
  }

  function clearBag() {
    bagEntries = [];
    Checkout.saveBag(bagEntries);
    renderBag();
  }

  function renderBag() {
    const order = Checkout.hydrateOrder(bagEntries, books);
    const countEl = $("#bag-count");
    const totalEl = $("#bag-total");
    const listEl = $("#bag-items");

    if (countEl) countEl.textContent = String(order.totalCount);
    if (totalEl) totalEl.textContent = `${currency}${order.totalAmount}`;

    // Sync "+ Add" card button indicators
    const inBagIds = new Set(order.items.map((i) => i.book.id));
    $$("[data-add-bag]").forEach((btn) => {
      const id = btn.getAttribute("data-add-bag");
      const inBag = inBagIds.has(id);
      btn.classList.toggle("is-in-bag", inBag);
      if (!btn.closest(".modal-actions") && !btn.closest(".book-showcase__info")) {
        btn.innerHTML = inBag
          ? `<span>✓ ಸೇರಿದೆ</span><span class="en-text">/ Added</span>`
          : `<span>+ ಚೀಲಕ್ಕೆ</span><span class="en-text">/ Add</span>`;
      }
    });

    if (!listEl) return;

    if (order.items.length === 0) {
      listEl.innerHTML = `
        <div class="bag-empty">
          <p>ನಿಮ್ಮ ಪುಸ್ತಕ ಚೀಲ ಖಾಲಿಯಾಗಿದೆ.</p>
          <p class="en-text">Your Book Bag is currently empty. Add books from the gallery or pick a curated set below.</p>
        </div>`;
      return;
    }

    listEl.innerHTML = order.items
      .map(
        ({ book, qty, subtotal }) => `
        <div class="bag-item">
          <div class="bag-item__thumb">
            <img src="${assetPrefix}${book.cover}" alt="${book.title}" />
          </div>
          <div>
            <h4 class="bag-item__title">${book.title}</h4>
            <p class="bag-item__meta">
              <span class="en-text">${book.title_en} · </span>${currency}${book.price} each
            </p>
            <div class="bag-item__controls">
              <div class="qty-stepper">
                <button type="button" data-bag-dec="${book.id}" aria-label="Decrease quantity">−</button>
                <span>${qty}</span>
                <button type="button" data-bag-inc="${book.id}" aria-label="Increase quantity">+</button>
              </div>
              <strong>${currency}${subtotal}</strong>
            </div>
          </div>
        </div>`
      )
      .join("");
  }

  function openBagDrawer() {
    const drawer = $("#bag-drawer");
    const trigger = $("#bag-trigger");
    if (!drawer) return;
    drawer.hidden = false;
    drawer.setAttribute("aria-hidden", "false");
    if (trigger) trigger.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
  }

  function closeBagDrawer() {
    const drawer = $("#bag-drawer");
    const trigger = $("#bag-trigger");
    if (!drawer) return;
    drawer.hidden = true;
    drawer.setAttribute("aria-hidden", "true");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
    if (!$("#book-modal") || $("#book-modal").hidden) {
      document.body.style.overflow = "";
    }
  }

  function getCustomerFields() {
    return {
      name: $("#customer-name")?.value.trim() || "",
      city: $("#customer-city")?.value.trim() || "",
    };
  }

  function initBagControls() {
    $("#bag-trigger")?.addEventListener("click", openBagDrawer);
    $("#bag-close")?.addEventListener("click", closeBagDrawer);
    $("#bag-drawer")?.addEventListener("click", (e) => {
      if (e.target === $("#bag-drawer")) closeBagDrawer();
    });

    $("#bag-items")?.addEventListener("click", (e) => {
      const incBtn = e.target.closest("[data-bag-inc]");
      const decBtn = e.target.closest("[data-bag-dec]");
      if (incBtn) updateQty(incBtn.getAttribute("data-bag-inc"), 1);
      if (decBtn) updateQty(decBtn.getAttribute("data-bag-dec"), -1);
    });

    $("#bundle-wordless")?.addEventListener("click", () => {
      const wordlessIds = books.filter((b) => b.collection === "shabdarahita").map((b) => b.id);
      addToBag(wordlessIds, true);
    });

    const addFullSet = () => addToBag(books.map((b) => b.id), true);
    $("#bundle-all")?.addEventListener("click", addFullSet);
    $("#add-full-set-hero")?.addEventListener("click", addFullSet);
    $("#add-full-set-footer")?.addEventListener("click", addFullSet);

    $("#clear-bag-btn")?.addEventListener("click", () => {
      clearBag();
      showToast("ಪುಸ್ತಕ ಚೀಲವನ್ನು ಖಾಲಿ ಮಾಡಲಾಗಿದೆ");
    });

    $("#checkout-primary-btn")?.addEventListener("click", () => {
      const order = Checkout.hydrateOrder(bagEntries, books);
      if (order.items.length === 0) {
        showToast("ದಯವಿಟ್ಟು ಮೊದಲು ಪುಸ್ತಕಗಳನ್ನು ಚೀಲಕ್ಕೆ ಸೇರಿಸಿ / Please add books first");
        return;
      }
      Checkout.initiatePaymentGateway(order, site, getCustomerFields(), {
        onSuccess: () => {
          clearBag();
          closeBagDrawer();
          showToast("ಪಾವತಿ ಯಶಸ್ವಿಯಾಗಿದೆ! ಧನ್ಯವಾದಗಳು.");
        },
        onFallback: () => {
          showToast("Opening WhatsApp order...");
        },
      });
    });

    $("#copy-order-btn")?.addEventListener("click", async () => {
      const order = Checkout.hydrateOrder(bagEntries, books);
      if (order.items.length === 0) {
        showToast("ಪುಸ್ತಕ ಚೀಲ ಖಾಲಿಯಾಗಿದೆ / Bag is empty");
        return;
      }
      const text = Checkout.buildOrderSummaryText(order, site, getCustomerFields());
      try {
        await navigator.clipboard.writeText(text);
        showToast("ಆರ್ಡರ್ ಪಟ್ಟಿಯನ್ನು ನಕಲಿಸಲಾಗಿದೆ / Order copied!");
      } catch (_err) {
        showToast("Please use WhatsApp button to send your order");
      }
    });

    // Global delegation for "+ Add" & collection set buttons
    document.addEventListener("click", (e) => {
      const addBtn = e.target.closest("[data-add-bag]");
      if (addBtn) {
        addToBag(addBtn.getAttribute("data-add-bag"));
      }
      const colBtn = e.target.closest("[data-add-collection]");
      if (colBtn) {
        const colId = colBtn.getAttribute("data-add-collection");
        const colIds = books.filter((b) => b.collection === colId).map((b) => b.id);
        addToBag(colIds, true);
      }
    });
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
      statusTextEl.textContent = `${visibleTotal} ಪುಸ್ತಕಗಳು ಕಾಣಿಸುತ್ತಿವೆ · Showing ${visibleTotal} of ${books.length} books`;
    }
    if (emptyEl) {
      emptyEl.hidden = visibleTotal > 0;
    }
  }

  function resetFilters() {
    activeCollection = "all";
    activeMedium = "all";
    searchQuery = "";

    $$("[data-filter-collection]").forEach((t) => {
      const active = t.getAttribute("data-filter-collection") === "all";
      t.classList.toggle("is-active", active);
      t.setAttribute("aria-selected", String(active));
    });
    $$("[data-filter-medium]").forEach((p) => {
      p.classList.toggle("is-active", p.getAttribute("data-filter-medium") === "all");
    });
    const searchInput = $("#catalog-search");
    if (searchInput) searchInput.value = "";
    applyFilters();
  }

  function initFilters() {
    $$("[data-filter-collection]").forEach((tab) => {
      tab.addEventListener("click", () => {
        activeCollection = tab.getAttribute("data-filter-collection");
        $$("[data-filter-collection]").forEach((t) => {
          const active = t === tab;
          t.classList.toggle("is-active", active);
          t.setAttribute("aria-selected", String(active));
        });
        applyFilters();
      });
    });

    $$("[data-filter-medium]").forEach((pill) => {
      pill.addEventListener("click", () => {
        activeMedium = pill.getAttribute("data-filter-medium");
        $$("[data-filter-medium]").forEach((p) => p.classList.toggle("is-active", p === pill));
        applyFilters();
      });
    });

    $("#catalog-search")?.addEventListener("input", (e) => {
      searchQuery = e.target.value;
      applyFilters();
    });

    $("#reset-filters")?.addEventListener("click", resetFilters);
    $("#empty-reset")?.addEventListener("click", resetFilters);
  }

  // --- Artwork Lightbox Modal ---
  function openBookModal(bookId) {
    const modal = $("#book-modal");
    const book = books.find((b) => b.id === bookId);
    if (!modal || !book) return;

    currentModalBookId = book.id;
    const stage = $("#modal-artwork-stage");
    if (stage) stage.classList.remove("is-zoomed");

    const coverEl = $("#modal-cover");
    coverEl.src = `${assetPrefix}${book.cover}`;
    coverEl.alt = `${book.title} (${book.title_en})`;

    const colEl = $("#modal-collection");
    colEl.textContent = book.collection_kn;
    colEl.style.setProperty("--tag-accent", book.collection_accent);

    $("#modal-catalog-num").textContent = `#${book.catalog_number}`;
    $("#modal-title").textContent = book.title;
    $("#modal-title-en").textContent = book.title_en;
    $("#modal-author").innerHTML = `${book.author} <span class="en-text">· ${book.author_en}</span>`;
    $("#modal-description").innerHTML = book.description_html;
    $("#modal-summary-en").textContent = book.summary_en;
    $("#modal-art-style").innerHTML = `${book.art_style} <span class="en-text">(${book.art_style_en})</span>`;
    $("#modal-size").textContent = book.size;
    $("#modal-price").textContent = `${currency}${book.price}`;

    $("#modal-add-bag").setAttribute("data-add-bag", book.id);
    $("#modal-whatsapp-direct").href = Checkout.buildSingleBookWhatsAppUrl(book, site);
    $("#modal-permalink").href = book.url;

    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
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
    if (!$("#bag-drawer") || $("#bag-drawer").hidden) {
      document.body.style.overflow = "";
    }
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

  function initModalAndZoom() {
    const modal = $("#book-modal");
    if (modal) {
      document.addEventListener("click", (e) => {
        const trigger = e.target.closest("[data-open-book]");
        if (!trigger) return;
        // Preserve Cmd/Ctrl+click or middle click to open dedicated book page in new tab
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

      const toggleModalZoom = () => {
        $("#modal-artwork-stage")?.classList.toggle("is-zoomed");
      };
      $("#modal-zoom-btn")?.addEventListener("click", toggleModalZoom);
      $("#modal-artwork-stage")?.addEventListener("click", toggleModalZoom);
    }

    // Standalone book detail page zoom & WhatsApp direct link
    const detailStage = $("#detail-artwork-stage");
    if (detailStage && window.__CURRENT_BOOK__) {
      const toggleDetailZoom = () => detailStage.classList.toggle("is-zoomed");
      detailStage.addEventListener("click", toggleDetailZoom);
      $("#detail-zoom-btn")?.addEventListener("click", toggleDetailZoom);

      const waBtn = $("#detail-whatsapp-btn");
      if (waBtn) {
        waBtn.href = Checkout.buildSingleBookWhatsAppUrl(window.__CURRENT_BOOK__, site);
      }
    }

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeBookModal();
        closeBagDrawer();
      } else if (currentModalBookId && e.key === "ArrowLeft") {
        stepModalBook(-1);
      } else if (currentModalBookId && e.key === "ArrowRight") {
        stepModalBook(1);
      }
    });

    // Deep link `#book=<id>` support
    if (window.location.hash.startsWith("#book=")) {
      const id = window.location.hash.slice("#book=".length);
      openBookModal(id);
    }
  }

  // --- Boot ---
  initLanguageToggle();
  initBagControls();
  initFilters();
  initModalAndZoom();
  renderBag();
})();
