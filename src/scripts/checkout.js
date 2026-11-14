/**
 * Yellara Pustaka — Book Bag & Future Payment Gateway Module
 * -----------------------------------------------------------
 * Currently places orders smoothly via WhatsApp, direct call, or copied list
 * (zero server cost, works on static GitHub Pages).
 *
 * Future Payment Gateway Hook:
 * Set `payment.mode` in `content/site.json` to:
 *   - "whatsapp" (default)
 *   - "upi"      (with `payment.upi_id` set)
 *   - "razorpay" (with `payment.razorpay_key_id` set)
 */
(function (global) {
  const STORAGE_KEY = "yp_book_bag_v1";

  function loadBag() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_err) {
      return [];
    }
  }

  function saveBag(items) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (_err) {
      // Ignore storage quota errors in restricted browsing modes
    }
  }

  function hydrateOrder(bagEntries, books) {
    const bookMap = new Map(books.map((b) => [b.id, b]));
    const items = bagEntries
      .map((entry) => {
        const book = bookMap.get(entry.id);
        if (!book || entry.qty <= 0) return null;
        return {
          book,
          qty: entry.qty,
          subtotal: book.price * entry.qty,
        };
      })
      .filter(Boolean);

    const totalCount = items.reduce((sum, item) => sum + item.qty, 0);
    const totalAmount = items.reduce((sum, item) => sum + item.subtotal, 0);
    return { items, totalCount, totalAmount };
  }

  function buildOrderSummaryText(order, site, customer) {
    const currency = site.payment?.currency || "₹";
    const lines = [
      `ನಮಸ್ಕಾರ ${site.publisher.name_kn} (${site.publisher.name_en}),`,
      "ಈ ಕೆಳಗಿನ ಪುಸ್ತಕಗಳನ್ನು ಆರ್ಡರ್ ಮಾಡಲು ಬಯಸುತ್ತೇನೆ / I would like to order:",
      "",
    ];

    order.items.forEach((item, index) => {
      lines.push(
        `${index + 1}. ${item.book.title} (${item.book.title_en}) × ${item.qty} = ${currency}${item.subtotal}`
      );
    });

    lines.push("");
    lines.push(`ಒಟ್ಟು ಮೊತ್ತ / Total: ${currency}${order.totalAmount} (${order.totalCount} books)`);

    if (customer?.name) lines.push(`ಹೆಸರು / Name: ${customer.name}`);
    if (customer?.city) lines.push(`ಊರು / City & PIN: ${customer.city}`);
    return lines.join("\n");
  }

  function buildWhatsAppUrl(text, whatsappNumber) {
    const cleanNum = String(whatsappNumber || "").replace(/\D/g, "");
    return `https://wa.me/${cleanNum}?text=${encodeURIComponent(text)}`;
  }

  function buildSingleBookWhatsAppUrl(book, site) {
    const singleOrder = {
      items: [{ book, qty: 1, subtotal: book.price }],
      totalCount: 1,
      totalAmount: book.price,
    };
    const text = buildOrderSummaryText(singleOrder, site, {});
    return buildWhatsAppUrl(text, site.contact.whatsapp_number);
  }

  /**
   * Future payment gateway dispatcher.
   * Supports WhatsApp (default), UPI deep link, or Razorpay Standard Checkout.
   */
  function initiatePaymentGateway(order, site, customer, callbacks) {
    const payment = site.payment || {};
    const mode = payment.mode || "whatsapp";
    const summaryText = buildOrderSummaryText(order, site, customer);

    if (mode === "upi" && payment.upi_id) {
      const upiUrl =
        `upi://pay?pa=${encodeURIComponent(payment.upi_id)}` +
        `&pn=${encodeURIComponent(payment.upi_name || site.publisher.name_en)}` +
        `&am=${encodeURIComponent(order.totalAmount)}` +
        `&cu=INR` +
        `&tn=${encodeURIComponent(`Yellara Pustaka (${order.totalCount} books)`)}`;
      global.location.href = upiUrl;
      return;
    }

    if (mode === "razorpay" && payment.razorpay_key_id) {
      launchRazorpayCheckout(order, site, customer, callbacks);
      return;
    }

    // Default active path: open WhatsApp with the formatted book bag
    const waUrl = buildWhatsAppUrl(summaryText, site.contact.whatsapp_number);
    global.open(waUrl, "_blank", "noopener,noreferrer");
  }

  function launchRazorpayCheckout(order, site, customer, callbacks) {
    const openWidget = () => {
      const options = {
        key: site.payment.razorpay_key_id,
        amount: Math.round(order.totalAmount * 100),
        currency: "INR",
        name: site.publisher.name_en,
        description: `${order.totalCount} Kannada Art Books`,
        prefill: { name: customer?.name || "" },
        notes: {
          books: order.items.map((i) => `${i.book.id}x${i.qty}`).join(", "),
          city: customer?.city || "",
        },
        handler: function (response) {
          if (callbacks?.onSuccess) callbacks.onSuccess(response);
        },
      };
      const rzp = new global.Razorpay(options);
      rzp.open();
    };

    if (typeof global.Razorpay === "function") {
      openWidget();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = openWidget;
    script.onerror = () => {
      if (callbacks?.onFallback) callbacks.onFallback();
      const summaryText = buildOrderSummaryText(order, site, customer);
      global.open(buildWhatsAppUrl(summaryText, site.contact.whatsapp_number), "_blank", "noopener,noreferrer");
    };
    document.head.appendChild(script);
  }

  global.YellaraCheckout = {
    loadBag,
    saveBag,
    hydrateOrder,
    buildOrderSummaryText,
    buildWhatsAppUrl,
    buildSingleBookWhatsAppUrl,
    initiatePaymentGateway,
  };
})(window);
