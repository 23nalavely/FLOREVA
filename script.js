/* =========================================================
   Floreva — interactions
   ========================================================= */

(() => {
  "use strict";

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

  const formatPrice = (value) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(value);

  const CHECKOUT_CUSTOMER_ID = 7;

  const CATEGORY_META = {
    1: { group: "fresh-bouquets", label: "Fresh Bouquet" },
    2: { group: "flower-boxes", label: "Flower Box" },
    3: { group: "hand-bouquets", label: "Hand Bouquet" },
    4: { group: "crochet-blooms", label: "Crochet Blooms" },
  };

  const escapeHtml = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[char]);

  /* ---------- Header state ---------- */

  const header = $("#site-header");

  const setHeaderState = () => {
    header.classList.toggle("is-scrolled", window.scrollY > 8);
  };

  setHeaderState();
  window.addEventListener("scroll", setHeaderState, { passive: true });

  /* ---------- Mobile navigation ---------- */

  const navToggle = $("#navToggle");
  const mainNav = $("#main-nav");

  const setNav = (open) => {
    mainNav.classList.toggle("is-open", open);
    navToggle.setAttribute("aria-expanded", String(open));
    navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    const use = navToggle.querySelector("use");
    if (use) use.setAttribute("href", open ? "#icon-close" : "#icon-menu");
  };

  navToggle.addEventListener("click", () => {
    setNav(!mainNav.classList.contains("is-open"));
  });

  $$(".nav-link, .nav-cta").forEach((link) => {
    link.addEventListener("click", () => setNav(false));
  });

  document.addEventListener("click", (event) => {
    if (!mainNav.classList.contains("is-open")) return;
    if (mainNav.contains(event.target) || navToggle.contains(event.target)) return;
    setNav(false);
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 980) setNav(false);
  });

  /* ---------- Scroll spy ---------- */

  const navLinks = $$(".nav-link");
  const spySections = ["home", "collections", "signature", "story", "contact"]
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  const updateActiveLink = () => {
    const marker = window.scrollY + window.innerHeight * 0.35;
    let current = spySections[0];

    spySections.forEach((section) => {
      const top = section.getBoundingClientRect().top + window.scrollY;
      if (top <= marker) current = section;
    });

    if (!current) return;

    navLinks.forEach((link) => {
      link.classList.toggle("is-active", link.getAttribute("href") === `#${current.id}`);
    });
  };

  updateActiveLink();
  window.addEventListener("scroll", updateActiveLink, { passive: true });
  window.addEventListener("resize", updateActiveLink);

  /* ---------- Reveal on scroll ---------- */

  const reveals = $$("[data-reveal]");

  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const delay = Number(entry.target.dataset.delay || 0);
          entry.target.style.transitionDelay = `${delay}ms`;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );

    reveals.forEach((el) => revealObserver.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }

  /* ---------- Animated statistics ---------- */

  const counters = $$("[data-count]");

  const animateCount = (el) => {
    const target = Number(el.dataset.count);
    const suffix = el.dataset.suffix || "";
    const duration = 1400;
    const start = performance.now();

    const tick = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = Math.round(target * eased);
      el.textContent = `${value.toLocaleString("id-ID")}${suffix}`;
      if (progress < 1) requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  };

  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const counterObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          animateCount(entry.target);
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.6 }
    );

    counters.forEach((el) => counterObserver.observe(el));
  }

  /* ---------- Toast ---------- */

  const toast = $("#toast");
  const toastMessage = $("#toastMessage");
  let toastTimer;

  const showToast = (message) => {
    toastMessage.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 3200);
  };

  const catalogStatus = $("#catalogStatus");
  const productGroups = $$(".product-group");
  let catalogLoading = false;

  const setProductGroupsVisible = (visible) => {
    productGroups.forEach((group) => {
      group.hidden = !visible;
    });
  };

  const showCatalogStatus = (message, { error = false, retry = false } = {}) => {
    catalogStatus.hidden = false;
    catalogStatus.classList.toggle("is-error", error);
    catalogStatus.innerHTML = `
      <p>${escapeHtml(message)}</p>
      ${retry ? '<button class="btn btn-outline" type="button" data-catalog-retry>Try again</button>' : ""}
    `;
  };

  const hideCatalogStatus = () => {
    catalogStatus.hidden = true;
    catalogStatus.classList.remove("is-error");
    catalogStatus.innerHTML = "";
  };

  const productCardMarkup = (product) => {
    const categoryId = Number(product.category_id);
    const meta = CATEGORY_META[categoryId];

    if (!meta) return "";

    const price = Number(product.price) || 0;
    const stock = Number(product.stock) || 0;
    const soldOut = stock <= 0;
    const stockClass = soldOut ? " is-out" : stock <= 10 ? " is-low" : "";
    const badge = product.badge
      ? `<span class="badge">${escapeHtml(product.badge)}</span>`
      : "";
    const buttonLabel = soldOut ? "Sold Out" : "Add to Cart";

    return `
      <article class="product-card is-visible${soldOut ? " is-sold-out" : ""}">
        <div class="product-media">
          <img src="${escapeHtml(product.image_path)}" alt="${escapeHtml(product.name)}" loading="lazy" width="640" height="640">
          ${badge}
          <button class="product-add" type="button" data-add data-id="${escapeHtml(product.product_id)}" data-name="${escapeHtml(product.name)}" data-price="${price}" data-img="${escapeHtml(product.image_path)}" data-category="${escapeHtml(meta.label)}"${soldOut ? " disabled" : ""}>
            <svg aria-hidden="true"><use href="#icon-plus"/></svg> ${buttonLabel}
          </button>
        </div>
        <div class="product-info">
          <span class="product-cat">${escapeHtml(meta.label)}</span>
          <h3>${escapeHtml(product.name)}</h3>
          <div class="product-bottom">
            <span class="price">${formatPrice(price)}</span>
            <span class="stock${stockClass}">Stock: ${stock}</span>
          </div>
        </div>
      </article>`;
  };

  const renderCatalog = (products) => {
    const grouped = new Map();

    products.forEach((product) => {
      const categoryId = Number(product.category_id);
      if (!CATEGORY_META[categoryId]) return;
      if (!grouped.has(categoryId)) grouped.set(categoryId, []);
      grouped.get(categoryId).push(product);
    });

    Object.entries(CATEGORY_META).forEach(([categoryId, meta]) => {
      const grid = $(`#${meta.group} .product-grid`);
      if (!grid) return;

      const items = grouped.get(Number(categoryId)) || [];
      grid.innerHTML = items.map(productCardMarkup).join("");
    });
  };

  const clearCatalog = () => {
    productGroups.forEach((group) => {
      const grid = $(".product-grid", group);
      if (grid) grid.innerHTML = "";
    });
  };

  const loadCatalog = async () => {
    if (catalogLoading) return;

    catalogLoading = true;
    setProductGroupsVisible(false);
    showCatalogStatus("Loading catalog…");

    try {
      const response = await fetch("/products");

      if (!response.ok) {
        const requestError = new Error(`Products request failed with ${response.status}`);
        requestError.status = response.status;
        throw requestError;
      }

      const products = await response.json();

      if (!Array.isArray(products)) {
        throw new Error("Invalid products response");
      }

      renderCatalog(products);
      hideCatalogStatus();
      setProductGroupsVisible(true);
    } catch (error) {
      clearCatalog();

      const message =
        error && error.status === 503
          ? "Catalog unavailable. One of the shards is down. Please try again."
          : "Catalog unavailable. Open http://localhost:3000 and make sure the API is running, then try again.";

      showCatalogStatus(message, {
        error: true,
        retry: true,
      });
    } finally {
      catalogLoading = false;
    }
  };

  catalogStatus.addEventListener("click", (event) => {
    if (event.target.closest("[data-catalog-retry]")) loadCatalog();
  });

  /* ---------- Cart ---------- */

  const cart = [];

  const cartToggle = $("#cartToggle");
  const cartDrawer = $("#cartDrawer");
  const cartOverlay = $("#cartOverlay");
  const cartItems = $("#cartItems");
  const cartSubtotal = $("#cartSubtotal");
  const cartHeadCount = $("#cartHeadCount");
  const cartCount = $("#cartCount");
  const cartCheckout = $("#cartCheckout");
  const cartClose = $("#cartClose");
  const cartError = $("#cartError");
  const cartResult = $("#cartResult");

  let lastFocused = null;
  let checkoutInFlight = false;

  const setCartError = (message = "") => {
    cartError.textContent = message;
    cartError.hidden = !message;
  };

  const clearCartResult = () => {
    cartResult.hidden = true;
    cartResult.innerHTML = "";
  };

  const cartQuantity = () => cart.reduce((sum, item) => sum + item.qty, 0);
  const cartTotal = () => cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  const renderCart = () => {
    const quantity = cartQuantity();

    cartCount.textContent = quantity;
    cartCount.classList.toggle("is-visible", quantity > 0);
    cartHeadCount.textContent = `(${quantity})`;
    cartSubtotal.textContent = formatPrice(cartTotal());
    cartCheckout.disabled = cart.length === 0 || checkoutInFlight;
    cartCheckout.textContent = checkoutInFlight ? "Processing…" : "Proceed to Checkout";

    if (cart.length === 0) {
      cartItems.innerHTML = cartResult.hidden
        ? `
        <div class="cart-empty">
          <svg aria-hidden="true"><use href="#flower-mark"/></svg>
          <h3>Your cart is empty</h3>
          <p>Let's find a bouquet worth remembering.</p>
          <button class="btn btn-outline cart-empty-btn" type="button">Explore Collections</button>
        </div>`
        : `
        <div class="cart-empty">
          <svg aria-hidden="true"><use href="#flower-mark"/></svg>
          <h3>Order confirmed</h3>
          <p>Thank you — your flowers are being prepared.</p>
          <button class="btn btn-outline cart-empty-btn" type="button">Continue Shopping</button>
        </div>`;
      return;
    }

    cartItems.innerHTML = cart
      .map(
        (item) => `
        <div class="cart-item" data-id="${escapeHtml(item.id)}">
          <img class="cart-thumb" src="${escapeHtml(item.img)}" alt="${escapeHtml(item.name)}" loading="lazy">
          <div class="cart-item-info">
            <h4>${escapeHtml(item.name)}</h4>
            <p class="cart-meta">${escapeHtml(item.category)}</p>
            <div class="cart-qty" aria-label="Quantity for ${escapeHtml(item.name)}">
              <button type="button" data-action="dec" aria-label="Decrease quantity">
                <svg aria-hidden="true"><use href="#icon-minus"/></svg>
              </button>
              <span>${item.qty}</span>
              <button type="button" data-action="inc" aria-label="Increase quantity">
                <svg aria-hidden="true"><use href="#icon-plus"/></svg>
              </button>
            </div>
          </div>
          <div class="cart-item-side">
            <span class="cart-price">${formatPrice(item.price * item.qty)}</span>
            <button class="cart-remove" type="button" data-action="remove">Remove</button>
          </div>
        </div>`
      )
      .join("");
  };

  const addToCart = (product) => {
    const existing = cart.find((item) => item.id === product.id);

    if (existing) {
      existing.qty += 1;
    } else {
      cart.push({ ...product, qty: 1 });
    }

    clearCartResult();
    setCartError("");
    renderCart();

    cartCount.classList.remove("bump");
    void cartCount.offsetWidth;
    cartCount.classList.add("bump");

    showToast(`"${product.name}" added to your cart.`);
  };

  const openCart = () => {
    lastFocused = document.activeElement;
    cartDrawer.setAttribute("aria-hidden", "false");
    cartToggle.setAttribute("aria-expanded", "true");
    document.body.classList.add("cart-open");
    requestAnimationFrame(() => {
      cartOverlay.classList.add("is-open");
      cartDrawer.classList.add("is-open");
    });
    window.setTimeout(() => cartClose.focus(), 120);
  };

  const closeCart = () => {
    cartDrawer.classList.remove("is-open");
    cartOverlay.classList.remove("is-open");
    cartDrawer.setAttribute("aria-hidden", "true");
    cartToggle.setAttribute("aria-expanded", "false");
    document.body.classList.remove("cart-open");
    if (lastFocused) lastFocused.focus();
  };

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-add]");
    if (!button || button.disabled) return;

    const { id, name, price, img, category } = button.dataset;
    addToCart({ id, name, price: Number(price), img, category });
  });

  cartToggle.addEventListener("click", () => {
    if (cartDrawer.classList.contains("is-open")) {
      closeCart();
    } else {
      openCart();
    }
  });

  cartClose.addEventListener("click", closeCart);
  cartOverlay.addEventListener("click", closeCart);

  cartItems.addEventListener("click", (event) => {
    const emptyButton = event.target.closest(".cart-empty-btn");
    if (emptyButton) {
      closeCart();
      document.getElementById("collections")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;

    const itemEl = actionButton.closest(".cart-item");
    if (!itemEl) return;

    const item = cart.find((entry) => entry.id === itemEl.dataset.id);
    if (!item) return;

    const action = actionButton.dataset.action;

    if (action === "inc") {
      item.qty += 1;
    } else if (action === "dec") {
      item.qty -= 1;
      if (item.qty < 1) cart.splice(cart.indexOf(item), 1);
    } else if (action === "remove") {
      cart.splice(cart.indexOf(item), 1);
    }

    clearCartResult();
    setCartError("");
    renderCart();
  });

  const showCartResult = (order) => {
    const orderId = String(order.order_id || "");
    const shortId = orderId ? orderId.slice(0, 8) : "—";
    const shards = Array.isArray(order.shards_used) ? order.shards_used.join(", ") : "";
    const itemCount = Array.isArray(order.items)
      ? order.items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0)
      : 0;

    cartResult.innerHTML = `
      <p class="cart-result-label">Order confirmed</p>
      <p class="cart-result-id" title="${escapeHtml(orderId)}">#${escapeHtml(shortId)}</p>
      <p class="cart-result-meta">${formatPrice(Number(order.total) || 0)} · ${itemCount} item${itemCount === 1 ? "" : "s"}${shards ? ` · ${escapeHtml(shards)}` : ""}</p>
    `;
    cartResult.hidden = false;
  };

  const submitOrder = async () => {
    if (cart.length === 0 || checkoutInFlight) return;

    checkoutInFlight = true;
    clearCartResult();
    setCartError("");
    renderCart();

    try {
      const response = await fetch("/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: CHECKOUT_CUSTOMER_ID,
          items: cart.map((item) => ({ product_id: item.id, qty: item.qty })),
        }),
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 409) {
          const product = payload.product_id ? ` (${payload.product_id})` : "";
          setCartError(`Insufficient stock${product}. Please adjust your cart.`);
        } else if (response.status === 503) {
          setCartError("Service unavailable. Your order was cancelled and any reserved stock was restored. Please try again.");
        } else {
          setCartError(payload.error || "Checkout failed. Please try again.");
        }
        return;
      }

      if (!payload.order_id) {
        setCartError("Order was processed, but the confirmation was invalid. Please try again.");
        return;
      }

      cart.length = 0;
      showCartResult(payload);
      showToast("Order confirmed.");
      loadCatalog();
    } catch {
      setCartError("Unable to reach the server. Please try again.");
    } finally {
      checkoutInFlight = false;
      renderCart();
    }
  };

  cartCheckout.addEventListener("click", submitOrder);

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (cartDrawer.classList.contains("is-open")) closeCart();
    if (mainNav.classList.contains("is-open")) setNav(false);
  });

  /* ---------- Placeholder links ---------- */

  $$('a[href="#"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      showToast("This page is part of the preview.");
    });
  });

  /* ---------- Year ---------- */

  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();

  /* ---------- Init ---------- */

  renderCart();
  loadCatalog();
})();
