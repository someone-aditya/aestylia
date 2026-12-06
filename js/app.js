/**
 * AESTYLIA — Interactive Storefront Engine
 * Pure vanilla JS, GitHub Pages compatible, localStorage cart persistence.
 */
(function () {
    "use strict";

    var BAG_KEY = "aestylia-bag";
    var RECENT_KEY = "aestylia-recently-viewed";
    var LOADER_SESSION_KEY = "aestylia-loader-seen";
    var products = window.AESTYLIA_PRODUCTS || [];
    var config = window.AESTYLIA_CONFIG || { currency: "₹" };

    function prefersReducedMotion() {
        return Boolean(
            window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        );
    }

    function escapeHTML(value) {
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function getProductById(id) {
        for (var i = 0; i < products.length; i++) {
            if (products[i].id === id) {
                return products[i];
            }
        }
        return null;
    }

    function formatPrice(amount) {
        return config.currency + Number(amount || 0).toLocaleString("en-IN");
    }

    /* ----------------------------------------------------------
       RECENTLY VIEWED ITEMS (localStorage)
    ---------------------------------------------------------- */
    function getRecentlyViewedIds() {
        var raw = [];
        try {
            raw = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
            if (!Array.isArray(raw)) raw = [];
        } catch (err) {
            raw = [];
        }
        var seen = {};
        return raw.filter(function (id) {
            if (typeof id !== "string" || !getProductById(id) || seen[id]) return false;
            seen[id] = true;
            return true;
        });
    }

    function trackRecentlyViewed(productId) {
        if (!getProductById(productId)) return;
        var current = getRecentlyViewedIds().filter(function (id) { return id !== productId; });
        current.unshift(productId);
        if (current.length > 4) current = current.slice(0, 4);
        try {
            localStorage.setItem(RECENT_KEY, JSON.stringify(current));
        } catch (err) {
            // Ignore storage quota errors gracefully
        }
    }

    function renderRecentlyViewedSection(excludeProductId) {
        var section = document.getElementById("recently-viewed-section");
        var grid = document.getElementById("recently-viewed-grid");
        if (!section || !grid) return;

        var ids = getRecentlyViewedIds().filter(function (id) {
            return !excludeProductId || id !== excludeProductId;
        });
        var items = ids.map(getProductById).filter(Boolean);

        if (!items.length) {
            section.hidden = true;
            grid.innerHTML = "";
            return;
        }

        grid.innerHTML = items.map(renderProductCardHTML).join("");
        section.hidden = false;
        refreshWishlistButtons();
    }

    /* ----------------------------------------------------------
       CART / SHOPPING BAG (localStorage)
    ---------------------------------------------------------- */
    function getBag() {
        var raw = [];
        try {
            raw = JSON.parse(localStorage.getItem(BAG_KEY) || "[]");
            if (!Array.isArray(raw)) raw = [];
        } catch (err) {
            raw = [];
        }

        var merged = [];
        raw.forEach(function (entry) {
            if (!entry || !entry.id || !entry.size) return;
            var product = getProductById(entry.id);
            var qty = Math.max(1, parseInt(entry.quantity, 10) || 1);
            var price = product ? product.price : Number(entry.price || 0);
            var name = product ? product.name : String(entry.name || "AESTYLIA PIECE");

            var existing = null;
            for (var i = 0; i < merged.length; i++) {
                if (merged[i].id === entry.id && merged[i].size === entry.size) {
                    existing = merged[i];
                    break;
                }
            }

            if (existing) {
                existing.quantity += qty;
            } else {
                merged.push({
                    id: entry.id,
                    name: name,
                    price: price,
                    size: entry.size,
                    quantity: qty
                });
            }
        });

        return merged;
    }

    function saveBag(bag, options) {
        try {
            localStorage.setItem(BAG_KEY, JSON.stringify(bag));
        } catch (err) {
            // Ignore storage quota errors gracefully
        }
        updateBagBadges(bag);
        if (options && options.fromSync) {
            if (document.getElementById("cart-products") && typeof window._aestyliaRenderCart === "function") {
                window._aestyliaRenderCart();
            }
        } else {
            window.dispatchEvent(new CustomEvent("aestylia:bag-changed", {
                detail: { bag: bag, fromSync: false }
            }));
        }
    }

    /* ----------------------------------------------------------
       WISHLIST STATE (localStorage + Cloud Sync Event Bridge)
    ---------------------------------------------------------- */
    var WISHLIST_KEY = "aestylia-wishlist";

    function getGuestWishlist() {
        var raw = [];
        try {
            raw = JSON.parse(localStorage.getItem(WISHLIST_KEY) || "[]");
            if (!Array.isArray(raw)) raw = [];
        } catch (err) {
            raw = [];
        }
        var seen = {};
        return raw.filter(function (id) {
            if (typeof id !== "string" || !getProductById(id) || seen[id]) return false;
            seen[id] = true;
            return true;
        });
    }

    function saveGuestWishlist(ids) {
        var seen = {};
        var clean = (Array.isArray(ids) ? ids : []).filter(function (id) {
            if (typeof id !== "string" || !getProductById(id) || seen[id]) return false;
            seen[id] = true;
            return true;
        });
        try {
            localStorage.setItem(WISHLIST_KEY, JSON.stringify(clean));
        } catch (err) {
            // Ignore storage errors
        }
        refreshWishlistButtons(clean);
        return clean;
    }

    function isWishlisted(productId, list) {
        var current = list || getGuestWishlist();
        return current.indexOf(productId) !== -1;
    }

    var PROMO_SESSION_KEY = "aestylia-active-promo";
    var WAITLIST_KEY = "aestylia-drop-waitlist";
    var LOCAL_ORDERS_KEY = "aestylia-local-orders";
    var STYLE_PROFILE_KEY = "aestylia-style-profile";
    var ACTIVITY_LOG_KEY = "aestylia-activity-log";

    function getActivityLog() {
        try {
            var raw = JSON.parse(localStorage.getItem(ACTIVITY_LOG_KEY) || "[]");
            return Array.isArray(raw) ? raw : [];
        } catch (err) {
            return [];
        }
    }

    function saveActivityLog(items) {
        try {
            localStorage.setItem(ACTIVITY_LOG_KEY, JSON.stringify((items || []).slice(0, 20)));
        } catch (err) {
            // Ignore storage errors
        }
        window.dispatchEvent(new CustomEvent("aestylia:activity-changed", {
            detail: { items: items || [] }
        }));
    }

    function recordActivity(title, detail) {
        if (!title) return;
        var current = getActivityLog();
        current.unshift({
            id: "act_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
            title: String(title),
            detail: String(detail || ""),
            timestamp: new Date().toLocaleString("en-IN")
        });
        saveActivityLog(current.slice(0, 20));
    }

    function dismissActivityItem(id) {
        var next = getActivityLog().filter(function (entry) { return entry.id !== id; });
        saveActivityLog(next);
        return next;
    }

    function clearActivityLog() {
        saveActivityLog([]);
    }

    function getStyleProfile() {
        try {
            var raw = JSON.parse(localStorage.getItem(STYLE_PROFILE_KEY) || "null");
            return raw && typeof raw === "object" ? raw : null;
        } catch (err) {
            return null;
        }
    }

    function getActivePromoCode() {
        try {
            return (sessionStorage.getItem(PROMO_SESSION_KEY) || "").trim().toUpperCase();
        } catch (err) {
            return "";
        }
    }

    function setActivePromoCode(code) {
        try {
            if (code) {
                sessionStorage.setItem(PROMO_SESSION_KEY, String(code).trim().toUpperCase());
            } else {
                sessionStorage.removeItem(PROMO_SESSION_KEY);
            }
        } catch (err) {
            // Ignore storage errors
        }
    }

    function evaluateBagTotals(bag, rawPromo) {
        var items = Array.isArray(bag) ? bag : getBag();
        var subtotal = items.reduce(function (sum, item) {
            return sum + Number(item.price) * Math.max(1, Number(item.quantity) || 1);
        }, 0);
        var code = rawPromo !== undefined ? String(rawPromo || "").trim().toUpperCase() : getActivePromoCode();
        var promoResult = { valid: false, code: "", discountAmount: 0, message: "" };
        if (code && typeof window.AESTYLIA_VALIDATE_PROMO === "function") {
            promoResult = window.AESTYLIA_VALIDATE_PROMO(code, subtotal);
            if (!promoResult.valid) {
                promoResult.discountAmount = 0;
            }
        }
        var total = Math.max(0, subtotal - (promoResult.valid ? promoResult.discountAmount : 0));
        return {
            subtotal: subtotal,
            discountAmount: promoResult.valid ? promoResult.discountAmount : 0,
            total: total,
            promo: promoResult
        };
    }

    function refreshWishlistButtons(list) {
        var current = list || getGuestWishlist();
        document.querySelectorAll("[data-wishlist-count]").forEach(function (badge) {
            badge.textContent = String(current.length);
        });
        document.querySelectorAll("[data-wishlist-id]").forEach(function (btn) {
            var id = btn.getAttribute("data-wishlist-id");
            var saved = current.indexOf(id) !== -1;
            btn.classList.toggle("is-saved", saved);
            btn.setAttribute("aria-pressed", saved ? "true" : "false");
            var product = getProductById(id);
            var labelText = btn.querySelector(".wishlist-btn-label");
            if (labelText) {
                labelText.textContent = saved ? "SAVED IN WISHLIST" : "SAVE TO WISHLIST";
            }
            if (product) {
                btn.setAttribute(
                    "aria-label",
                    (saved ? "Remove " : "Save ") + product.name + (saved ? " from wishlist" : " to wishlist")
                );
            }
        });
        if (typeof window._aestyliaRenderWishlistDrawer === "function") {
            window._aestyliaRenderWishlistDrawer();
        }
    }

    function toggleWishlistItem(productId) {
        var product = getProductById(productId);
        if (!product) return false;
        var current = getGuestWishlist();
        var idx = current.indexOf(productId);
        var saved = false;
        if (idx !== -1) {
            current.splice(idx, 1);
            saved = false;
            showToast("REMOVED FROM WISHLIST", product.name);
            recordActivity("Wishlist updated", "Removed " + product.name + " from wishlist");
        } else {
            current.push(productId);
            saved = true;
            showToast("SAVED TO WISHLIST", product.name);
            recordActivity("Saved to wishlist", product.name + " added to your curated saves");
        }
        saveGuestWishlist(current);
        window.dispatchEvent(new CustomEvent("aestylia:wishlist-toggle", {
            detail: { productId: productId, saved: saved }
        }));
        return saved;
    }

    function initWishlistControls() {
        refreshWishlistButtons();
        document.addEventListener("click", function (event) {
            if (!(event.target instanceof Element)) return;
            var btn = event.target.closest("[data-wishlist-id]");
            if (!btn) return;
            event.preventDefault();
            event.stopPropagation();
            var id = btn.getAttribute("data-wishlist-id");
            if (id) toggleWishlistItem(id);
        });
    }

    function getBagCount(bag) {
        var items = bag || getBag();
        return items.reduce(function (total, item) {
            return total + Math.max(1, Number(item.quantity) || 1);
        }, 0);
    }

    var lastBagCount = null;

    function updateBagBadges(bag) {
        var currentBag = bag || getBag();
        var count = getBagCount(currentBag);
        document.querySelectorAll("[data-bag-count], #bag-count").forEach(function (el) {
            el.textContent = String(count);
        });
        if (lastBagCount !== null && count !== lastBagCount) {
            document.querySelectorAll(".bag-link").forEach(function (el) {
                el.classList.remove("is-pulsed");
                void el.offsetWidth;
                el.classList.add("is-pulsed");
            });
        }
        lastBagCount = count;
        if (typeof window._aestyliaRenderBagDrawer === "function") {
            window._aestyliaRenderBagDrawer();
        }
    }

    function addItemToBag(productId, size, quantity) {
        var product = getProductById(productId);
        var qty = Math.max(1, parseInt(quantity, 10) || 1);
        if (!product || !size) return false;

        var bag = getBag();
        var found = false;

        for (var i = 0; i < bag.length; i++) {
            if (bag[i].id === product.id && bag[i].size === size) {
                bag[i].quantity += qty;
                found = true;
                break;
            }
        }

        if (!found) {
            bag.push({
                id: product.id,
                name: product.name,
                price: product.price,
                size: size,
                quantity: qty
            });
        }

        saveBag(bag);
        var msg = qty > 1
            ? product.name + " — SIZE " + size + " × " + qty
            : product.name + " — SIZE " + size;
        showToast("ADDED TO YOUR BAG", msg);
        return true;
    }

    function flashAddedButton(btn, label, onRestore) {
        if (!btn) return;
        if (!btn.dataset.origHtml) {
            btn.dataset.origHtml = btn.innerHTML;
        }
        if (btn._addedTimer) {
            clearTimeout(btn._addedTimer);
        }
        btn.classList.add("is-added");
        btn.textContent = label || "ADDED ✓";
        btn._addedTimer = setTimeout(function () {
            btn.classList.remove("is-added");
            if (btn.dataset.origHtml) {
                btn.innerHTML = btn.dataset.origHtml;
            }
            if (typeof onRestore === "function") {
                onRestore();
            }
            btn._addedTimer = null;
        }, 720);
    }

    /* ----------------------------------------------------------
       MOBILE DRAWER
    ---------------------------------------------------------- */
    function initNavbar() {
        var toggle = document.getElementById("nav-toggle");
        var drawer = document.getElementById("mobile-drawer");
        var closeBtn = document.getElementById("drawer-close");
        var backdrop = document.getElementById("drawer-backdrop");

        if (!toggle || !drawer) return;

        function openDrawer() {
            drawer.classList.add("is-open");
            if (backdrop) backdrop.classList.add("is-open");
            drawer.setAttribute("aria-hidden", "false");
            toggle.setAttribute("aria-expanded", "true");
            document.body.classList.add("menu-open");
            if (closeBtn) closeBtn.focus();
        }

        function closeDrawer() {
            drawer.classList.remove("is-open");
            if (backdrop) backdrop.classList.remove("is-open");
            drawer.setAttribute("aria-hidden", "true");
            toggle.setAttribute("aria-expanded", "false");
            document.body.classList.remove("menu-open");
        }

        toggle.addEventListener("click", function () {
            if (drawer.classList.contains("is-open")) {
                closeDrawer();
            } else {
                openDrawer();
            }
        });

        if (closeBtn) {
            closeBtn.addEventListener("click", function () {
                closeDrawer();
                toggle.focus();
            });
        }

        if (backdrop) {
            backdrop.addEventListener("click", closeDrawer);
        }

        drawer.querySelectorAll("a").forEach(function (link) {
            link.addEventListener("click", closeDrawer);
        });

        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && drawer.classList.contains("is-open")) {
                closeDrawer();
                toggle.focus();
            }
        });
    }

    /* ----------------------------------------------------------
       PRODUCT CARD HTML TEMPLATE & INLINE QUICK-SIZE ADD
    ---------------------------------------------------------- */
    function getProductShadeHex(product) {
        if (!product) return "#11110F";
        if (product.id === "graphic") return "#F0EEE8";
        if (product.id === "oversized") return "#3A3A37";
        return "#11110F";
    }

    function getProductShadeKey(product) {
        if (!product) return "black";
        if (product.id === "graphic") return "cream";
        if (product.id === "oversized") return "charcoal";
        return "black";
    }

    function getProductFitKey(product) {
        if (!product) return "classic";
        if (product.id === "graphic") return "box";
        if (product.id === "oversized") return "oversized";
        return "classic";
    }

    function renderProductCardHTML(product, index) {
        var delay = (typeof index === "number" ? (index % 3) * 0.07 : 0).toFixed(2);
        var secondaryHTML = product.secondaryImage
            ? '<img src="' + product.secondaryImage + '" alt="" class="product-img-secondary" aria-hidden="true" loading="lazy">'
            : "";
        var saved = isWishlisted(product.id);
        var sizes = product.sizes || ["S", "M", "L", "XL"];
        var shadeHex = getProductShadeHex(product);
        var shadeName = String(product.colorLabel || "").split("·")[0].trim() || "Drop 001";

        var inlineSizePillsHTML = sizes.map(function (size, sIdx) {
            var activeCls = sIdx === 1 ? " is-selected" : "";
            return '<button type="button" class="card-size-pill' + activeCls + '" data-card-size-select="' + product.id + '" data-size="' + size + '" aria-pressed="' + (sIdx === 1 ? "true" : "false") + '">' + size + "</button>";
        }).join("");

        var badgeLabel = product.badgeLabel || (product.isNewArrival ? "NEW · DROP 001" : "");
        var newFlagHTML = badgeLabel
            ? '<span class="product-card-flag">' + escapeHTML(badgeLabel) + "</span>"
            : "";

        return (
            '<article class="product-card card-enter" data-selected-size="M" style="animation-delay:' + delay + 's">' +
            '  <div class="product-card-media-wrap">' +
            newFlagHTML +
            '    <button type="button" class="wishlist-btn' + (saved ? " is-saved" : "") + '" data-wishlist-id="' + product.id + '" aria-pressed="' + (saved ? "true" : "false") + '" aria-label="' + (saved ? "Remove " : "Save ") + product.name + (saved ? " from wishlist" : " to wishlist") + '">' +
            '      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 20.4s-7-4.5-9.2-8.7C1 8.3 2.8 4.5 6.8 4.5c2.1 0 3.9 1.1 5.2 2.8 1.3-1.7 3.1-2.8 5.2-2.8 4 0 5.8 3.8 4 7.2-2.2 4.2-9.2 8.7-9.2 8.7Z"/></svg>' +
            "    </button>" +
            '    <a href="product.html?id=' + encodeURIComponent(product.id) + '" class="product-card-link">' +
            '      <div class="product-media">' +
            '        <img src="' + product.image + '" alt="' + escapeHTML(product.imageAlt) + '" class="product-img-primary" loading="lazy">' +
            secondaryHTML +
            '        <div class="product-hover-bar" aria-hidden="true">' +
            "          <span>" + escapeHTML(product.index + " · " + product.categoryLabel) + "</span>" +
            "          <span>VIEW PIECE ↗</span>" +
            "        </div>" +
            "      </div>" +
            "    </a>" +
            "  </div>" +
            '  <a href="product.html?id=' + encodeURIComponent(product.id) + '" class="product-meta">' +
            '    <p class="product-meta-eyebrow">' + escapeHTML(product.index + " · " + product.collectionLabel) + "</p>" +
            '    <div class="product-meta-top">' +
            "      <h3>" + escapeHTML(product.name) + "</h3>" +
            '      <span class="product-card-price">' + formatPrice(product.price) + "</span>" +
            "    </div>" +
            '    <p class="product-card-shade"><span class="product-shade-swatch" style="background:' + shadeHex + ';" aria-hidden="true"></span>' + escapeHTML(shadeName) + "</p>" +
            "  </a>" +
            '  <div class="card-inline-sizes" role="group" aria-label="Select size and quick add ' + escapeHTML(product.name) + '">' +
            inlineSizePillsHTML +
            '    <button type="button" class="card-quick-add-btn" data-card-quick-add="' + product.id + '">+ QUICK ADD</button>' +
            "  </div>" +
            '  <div class="product-card-actions">' +
            '    <a href="product.html?id=' + encodeURIComponent(product.id) + '" class="card-action-btn">VIEW PIECE</a>' +
            '    <button type="button" class="card-action-btn" data-quick-id="' + product.id + '">QUICK VIEW</button>' +
            "  </div>" +
            "</article>"
        );
    }

    function initInlineCardSizeAdd() {
        document.addEventListener("click", function (event) {
            if (!(event.target instanceof Element)) return;

            var sizePill = event.target.closest("[data-card-size-select]");
            if (sizePill) {
                var card = sizePill.closest(".product-card");
                var pid = sizePill.getAttribute("data-card-size-select");
                var size = sizePill.getAttribute("data-size") || "M";
                if (card) {
                    card.setAttribute("data-selected-size", size);
                    card.querySelectorAll('[data-card-size-select="' + pid + '"]').forEach(function (pill) {
                        var active = pill === sizePill;
                        pill.classList.toggle("is-selected", active);
                        pill.setAttribute("aria-pressed", active ? "true" : "false");
                    });
                }
                return;
            }

            var quickAdd = event.target.closest("[data-card-quick-add]");
            if (quickAdd) {
                var prodId = quickAdd.getAttribute("data-card-quick-add");
                var parentCard = quickAdd.closest(".product-card");
                var chosenSize = (parentCard && parentCard.getAttribute("data-selected-size")) || "M";
                if (addItemToBag(prodId, chosenSize, 1)) {
                    flashAddedButton(quickAdd, "ADDED ✓");
                    if (typeof window._aestyliaOpenBagDrawer === "function") {
                        window._aestyliaOpenBagDrawer(quickAdd);
                    }
                }
            }
        });
    }

    /* ----------------------------------------------------------
       SHOP PAGE: MULTI-FILTER (CATEGORY, SIZE, COLOR, FIT, PRICE),
       URL STATE PERSISTENCE, ACTIVE CHIPS & MOBILE COLLAPSE
    ---------------------------------------------------------- */
    function initShopPage() {
        var grid = document.getElementById("shop-grid");
        if (!grid) return;

        var filterButtons = document.querySelectorAll(".filter-btn[data-category]");
        var sizeButtons = document.querySelectorAll("[data-size-filter]");
        var colorButtons = document.querySelectorAll("[data-color-filter]");
        var fitButtons = document.querySelectorAll("[data-fit-filter]");
        var priceSelect = document.getElementById("shop-price");
        var sortSelect = document.getElementById("shop-sort");
        var countEl = document.getElementById("shop-count");
        var mobileCountEl = document.getElementById("shop-mobile-count");
        var activeFiltersBar = document.getElementById("shop-active-filters");
        var toolbarEl = document.getElementById("shop-toolbar");
        var mobileToggleBtn = document.getElementById("shop-mobile-filter-toggle");

        var params = new URLSearchParams(window.location.search);
        var rawCat = (params.get("category") || "all").toLowerCase();
        if (rawCat === "oversized") rawCat = "streetwear";
        var validCategories = ["all", "tshirts", "essentials", "graphic", "streetwear"];
        var validSizes = ["all", "S", "M", "L", "XL"];
        var validColors = ["all", "black", "cream", "charcoal"];
        var validFits = ["all", "classic", "box", "oversized"];
        var validPrices = ["all", "under-900", "900-plus"];
        var validSorts = ["featured", "price-asc", "price-desc"];

        var activeCategory = validCategories.indexOf(rawCat) !== -1 ? rawCat : "all";
        var rawSize = (params.get("size") || "all").toUpperCase();
        var activeSize = rawSize === "ALL" ? "all" : (validSizes.indexOf(rawSize) !== -1 ? rawSize : "all");
        var rawColor = (params.get("color") || "all").toLowerCase();
        var activeColor = validColors.indexOf(rawColor) !== -1 ? rawColor : "all";
        var rawFit = (params.get("fit") || "all").toLowerCase();
        var activeFit = validFits.indexOf(rawFit) !== -1 ? rawFit : "all";
        var rawPrice = (params.get("price") || "all").toLowerCase();
        var activePrice = validPrices.indexOf(rawPrice) !== -1 ? rawPrice : "all";
        var rawSort = (params.get("sort") || "featured").toLowerCase();
        var activeSort = validSorts.indexOf(rawSort) !== -1 ? rawSort : "featured";

        if (priceSelect) priceSelect.value = activePrice;
        if (sortSelect) sortSelect.value = activeSort;

        if (mobileToggleBtn && toolbarEl) {
            mobileToggleBtn.addEventListener("click", function () {
                var collapsed = toolbarEl.classList.toggle("is-collapsed-mobile");
                mobileToggleBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
                var icon = mobileToggleBtn.querySelector("span");
                if (icon) icon.textContent = collapsed ? "+" : "−";
            });
        }

        function syncShopUrl() {
            try {
                var url = new URL(window.location.href);
                var pairs = [
                    ["category", activeCategory, "all"],
                    ["size", activeSize, "all"],
                    ["color", activeColor, "all"],
                    ["fit", activeFit, "all"],
                    ["price", activePrice, "all"],
                    ["sort", activeSort, "featured"]
                ];
                pairs.forEach(function (pair) {
                    if (pair[1] && pair[1] !== pair[2]) {
                        url.searchParams.set(pair[0], pair[1]);
                    } else {
                        url.searchParams.delete(pair[0]);
                    }
                });
                window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""));
            } catch (err) {
                // Ignore restricted history state contexts
            }
        }

        function updateFilterButtons() {
            filterButtons.forEach(function (btn) {
                var isMatch = btn.dataset.category === activeCategory;
                btn.classList.toggle("is-active", isMatch);
                btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
            });
            sizeButtons.forEach(function (btn) {
                var isMatch = btn.getAttribute("data-size-filter") === activeSize;
                btn.classList.toggle("is-active", isMatch);
                btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
            });
            colorButtons.forEach(function (btn) {
                var isMatch = btn.getAttribute("data-color-filter") === activeColor;
                btn.classList.toggle("is-active", isMatch);
                btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
            });
            fitButtons.forEach(function (btn) {
                var isMatch = btn.getAttribute("data-fit-filter") === activeFit;
                btn.classList.toggle("is-active", isMatch);
                btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
            });
        }

        function resetAllFilters() {
            activeCategory = "all";
            activeSize = "all";
            activeColor = "all";
            activeFit = "all";
            activePrice = "all";
            activeSort = "featured";
            if (priceSelect) priceSelect.value = "all";
            if (sortSelect) sortSelect.value = "featured";
            updateFilterButtons();
            renderShop();
        }

        function renderActiveFilterChips() {
            if (!activeFiltersBar) return;
            var chips = [];
            if (activeCategory !== "all") chips.push({ key: "category", label: "Collection: " + activeCategory });
            if (activeSize !== "all") chips.push({ key: "size", label: "Size: " + activeSize });
            if (activeColor !== "all") chips.push({ key: "color", label: "Color: " + activeColor });
            if (activeFit !== "all") chips.push({ key: "fit", label: "Fit: " + activeFit });
            if (activePrice !== "all") chips.push({ key: "price", label: activePrice === "under-900" ? "Under ₹900" : "₹900+" });

            if (!chips.length) {
                activeFiltersBar.hidden = true;
                activeFiltersBar.innerHTML = "";
                return;
            }

            activeFiltersBar.hidden = false;
            activeFiltersBar.innerHTML =
                '<span class="shop-filter-label">ACTIVE</span>' +
                chips.map(function (c) {
                    return '<button type="button" class="shop-active-chip" data-clear-filter="' + escapeHTML(c.key) + '">' + escapeHTML(c.label) + ' <span aria-hidden="true">×</span></button>';
                }).join("") +
                '<button type="button" class="shop-clear-all-btn" id="shop-clear-all-btn">CLEAR ALL</button>';
        }

        function matchesCategory(item) {
            if (activeCategory === "all") return true;
            if (activeCategory === "tshirts") return item.fitType === "tshirts";
            return item.category === activeCategory;
        }

        function matchesSize(item) {
            if (activeSize === "all") return true;
            return Array.isArray(item.sizes) && item.sizes.indexOf(activeSize) !== -1;
        }

        function matchesColor(item) {
            if (activeColor === "all") return true;
            return getProductShadeKey(item) === activeColor;
        }

        function matchesFit(item) {
            if (activeFit === "all") return true;
            return getProductFitKey(item) === activeFit;
        }

        function matchesPrice(item) {
            if (activePrice === "under-900") return item.price < 900;
            if (activePrice === "900-plus") return item.price >= 900;
            return true;
        }

        function renderShop() {
            syncShopUrl();
            renderActiveFilterChips();

            var filtered = products.filter(function (item) {
                return matchesCategory(item) && matchesSize(item) && matchesColor(item) && matchesFit(item) && matchesPrice(item);
            });

            if (activeSort === "price-asc") {
                filtered.sort(function (a, b) { return a.price - b.price; });
            } else if (activeSort === "price-desc") {
                filtered.sort(function (a, b) { return b.price - a.price; });
            } else {
                filtered.sort(function (a, b) { return a.featuredOrder - b.featuredOrder; });
            }

            var label = filtered.length === 1 ? "PIECE" : "PIECES";
            if (countEl) {
                countEl.textContent = "SHOWING " + String(filtered.length).padStart(2, "0") + " OF " + String(products.length).padStart(2, "0") + " " + label;
            }
            if (mobileCountEl) {
                mobileCountEl.textContent = String(filtered.length).padStart(2, "0") + " " + label;
            }

            if (filtered.length === 0) {
                grid.innerHTML =
                    '<div class="shop-empty">' +
                    '  <p class="eyebrow">NO MATCHES</p>' +
                    "  <h3>NO PIECES MATCH THIS FILTER.</h3>" +
                    "  <p>Adjust your category, colorway, fit, or price selection to view the full DROP 001 edit.</p>" +
                    '  <button type="button" class="btn btn-primary" id="shop-reset-filters">RESET FILTERS</button>' +
                    "</div>";
                var resetBtn = document.getElementById("shop-reset-filters");
                if (resetBtn) resetBtn.addEventListener("click", resetAllFilters);
                return;
            }

            grid.innerHTML = filtered.map(renderProductCardHTML).join("");
            refreshWishlistButtons();
        }

        if (activeFiltersBar) {
            activeFiltersBar.addEventListener("click", function (event) {
                if (!(event.target instanceof Element)) return;
                if (event.target.closest("#shop-clear-all-btn")) {
                    resetAllFilters();
                    return;
                }
                var chip = event.target.closest("[data-clear-filter]");
                if (!chip) return;
                var key = chip.getAttribute("data-clear-filter");
                if (key === "category") activeCategory = "all";
                if (key === "size") activeSize = "all";
                if (key === "color") activeColor = "all";
                if (key === "fit") activeFit = "all";
                if (key === "price") {
                    activePrice = "all";
                    if (priceSelect) priceSelect.value = "all";
                }
                updateFilterButtons();
                renderShop();
            });
        }

        filterButtons.forEach(function (btn) {
            btn.addEventListener("click", function () {
                activeCategory = btn.dataset.category || "all";
                updateFilterButtons();
                renderShop();
            });
        });

        sizeButtons.forEach(function (btn) {
            btn.addEventListener("click", function () {
                activeSize = btn.getAttribute("data-size-filter") || "all";
                updateFilterButtons();
                renderShop();
            });
        });

        colorButtons.forEach(function (btn) {
            btn.addEventListener("click", function () {
                activeColor = btn.getAttribute("data-color-filter") || "all";
                updateFilterButtons();
                renderShop();
            });
        });

        fitButtons.forEach(function (btn) {
            btn.addEventListener("click", function () {
                activeFit = btn.getAttribute("data-fit-filter") || "all";
                updateFilterButtons();
                renderShop();
            });
        });

        if (priceSelect) {
            priceSelect.addEventListener("change", function () {
                activePrice = priceSelect.value || "all";
                renderShop();
            });
        }

        if (sortSelect) {
            sortSelect.addEventListener("change", function () {
                activeSort = sortSelect.value || "featured";
                renderShop();
            });
        }

        updateFilterButtons();
        renderShop();
        renderRecentlyViewedSection(null);
        renderStyleRecommendations([]);
    }

    /* ----------------------------------------------------------
       PRODUCT PAGE: GALLERY, SIZING, QUANTITY, ADD TO BAG, RELATED
    ---------------------------------------------------------- */
    function initProductPage() {
        var pageEl = document.getElementById("product-page");
        if (!pageEl) return;

        var params = new URLSearchParams(window.location.search);
        var requestedId = params.get("id") || "core";
        var product = getProductById(requestedId) || getProductById("core");
        if (!product) return;

        var selectedSize = "";
        var selectedQty = 1;

        document.title = product.name + " | AESTYLIA";

        var metaDesc = document.querySelector('meta[name="description"]');
        if (metaDesc) {
            metaDesc.setAttribute("content", product.name + " — " + product.description + " AESTYLIA " + product.drop + ".");
        }

        var breadcrumbCat = document.getElementById("breadcrumb-category");
        var breadcrumbName = document.getElementById("breadcrumb-product");
        if (breadcrumbCat) {
            breadcrumbCat.textContent = product.categoryLabel;
            breadcrumbCat.href = "shop.html?category=" + encodeURIComponent(product.category);
        }
        if (breadcrumbName) breadcrumbName.textContent = product.name;

        var activeGalleryIndex = 0;
        var stageFrame = document.getElementById("product-stage-frame");
        var imgEl = document.getElementById("product-image");
        var thumbsWrap = document.getElementById("product-gallery-thumbs");
        var gallery = (product.gallery && product.gallery.length)
            ? product.gallery
            : [{ src: product.image, alt: product.imageAlt, label: "Studio View" }];

        function setGalleryIndex(idx) {
            var safeIdx = Math.max(0, Math.min(gallery.length - 1, idx));
            activeGalleryIndex = safeIdx;
            var entry = gallery[safeIdx] || gallery[0];
            if (!imgEl || !entry) return;

            imgEl.classList.add("is-switching");
            setTimeout(function () {
                imgEl.src = entry.src;
                imgEl.alt = entry.alt;
                imgEl.classList.remove("is-switching");
            }, prefersReducedMotion() ? 0 : 110);

            if (thumbsWrap) {
                thumbsWrap.querySelectorAll(".gallery-thumb").forEach(function (thumb, tIdx) {
                    var active = tIdx === safeIdx;
                    thumb.classList.toggle("is-active", active);
                    thumb.setAttribute("aria-pressed", active ? "true" : "false");
                });
            }
        }

        if (imgEl && gallery[0]) {
            imgEl.src = gallery[0].src;
            imgEl.alt = gallery[0].alt;
        }

        if (thumbsWrap) {
            thumbsWrap.innerHTML = gallery.map(function (entry, idx) {
                var num = String(idx + 1).padStart(2, "0");
                var activeClass = idx === 0 ? " is-active" : "";
                return (
                    '<button type="button" class="gallery-thumb' + activeClass + '" data-gallery-index="' + idx + '" aria-pressed="' + (idx === 0 ? "true" : "false") + '">' +
                    '  <img src="' + entry.src + '" alt="' + escapeHTML(entry.label) + '">' +
                    '  <span class="gallery-thumb-label">' + num + " / " + escapeHTML(entry.label) + "</span>" +
                    "</button>"
                );
            }).join("");

            thumbsWrap.addEventListener("click", function (event) {
                if (!(event.target instanceof Element)) return;
                var thumbBtn = event.target.closest("[data-gallery-index]");
                if (!thumbBtn) return;
                var idx = Number(thumbBtn.getAttribute("data-gallery-index"));
                setGalleryIndex(idx);
            });
        }

        // Desktop hover zoom lens + Zoom Lightbox Modal
        if (stageFrame && imgEl && !prefersReducedMotion() && window.matchMedia && window.matchMedia("(pointer: fine)").matches) {
            stageFrame.addEventListener("mousemove", function (event) {
                var rect = stageFrame.getBoundingClientRect();
                var px = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
                var py = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
                stageFrame.classList.add("is-zooming");
                imgEl.style.transformOrigin = px.toFixed(1) + "% " + py.toFixed(1) + "%";
                imgEl.style.transform = "scale(1.85)";
            });
            stageFrame.addEventListener("mouseleave", function () {
                stageFrame.classList.remove("is-zooming");
                imgEl.style.transform = "";
                imgEl.style.transformOrigin = "";
            });
        }

        var zoomModal = document.getElementById("zoom-modal");
        var zoomBackdrop = document.getElementById("zoom-modal-backdrop");
        var zoomImg = document.getElementById("zoom-modal-img");
        var zoomCaption = document.getElementById("zoom-modal-caption");
        var zoomCounter = document.getElementById("zoom-modal-counter");
        var zoomClose = document.getElementById("zoom-modal-close");
        var zoomPrev = document.getElementById("zoom-prev");
        var zoomNext = document.getElementById("zoom-next");
        var zoomOpenBtn = document.getElementById("product-zoom-open");
        var zoomLastTrigger = null;

        function renderZoomSlide() {
            var entry = gallery[activeGalleryIndex] || gallery[0];
            if (!entry || !zoomImg) return;
            zoomImg.classList.remove("is-magnified");
            zoomImg.src = entry.src;
            zoomImg.alt = entry.alt;
            if (zoomCaption) zoomCaption.textContent = product.name + " — " + entry.label;
            if (zoomCounter) {
                zoomCounter.textContent = String(activeGalleryIndex + 1).padStart(2, "0") + " / " + String(gallery.length).padStart(2, "0");
            }
        }

        function openZoomModal(trigger) {
            if (!zoomModal) return;
            zoomLastTrigger = trigger || null;
            renderZoomSlide();
            zoomModal.hidden = false;
            if (zoomBackdrop) zoomBackdrop.classList.add("is-open");
            requestAnimationFrame(function () {
                zoomModal.classList.add("is-open");
            });
            document.body.classList.add("menu-open");
            if (zoomClose) zoomClose.focus();
        }

        function closeZoomModal() {
            if (!zoomModal || zoomModal.hidden) return;
            zoomModal.classList.remove("is-open");
            if (zoomBackdrop) zoomBackdrop.classList.remove("is-open");
            document.body.classList.remove("menu-open");
            setTimeout(function () {
                zoomModal.hidden = true;
            }, prefersReducedMotion() ? 0 : 250);
            if (zoomLastTrigger && typeof zoomLastTrigger.focus === "function") {
                zoomLastTrigger.focus();
            }
        }

        if (zoomOpenBtn) {
            zoomOpenBtn.addEventListener("click", function (event) {
                event.stopPropagation();
                openZoomModal(zoomOpenBtn);
            });
        }
        if (stageFrame) {
            stageFrame.addEventListener("click", function () {
                openZoomModal(zoomOpenBtn || stageFrame);
            });
        }
        if (zoomClose) zoomClose.addEventListener("click", closeZoomModal);
        if (zoomBackdrop) zoomBackdrop.addEventListener("click", closeZoomModal);
        if (zoomImg) {
            zoomImg.addEventListener("click", function () {
                zoomImg.classList.toggle("is-magnified");
            });
        }
        if (zoomPrev) {
            zoomPrev.addEventListener("click", function () {
                var nextIdx = (activeGalleryIndex - 1 + gallery.length) % gallery.length;
                setGalleryIndex(nextIdx);
                renderZoomSlide();
            });
        }
        if (zoomNext) {
            zoomNext.addEventListener("click", function () {
                var nextIdx = (activeGalleryIndex + 1) % gallery.length;
                setGalleryIndex(nextIdx);
                renderZoomSlide();
            });
        }

        // Size Guide Modal
        var sizeModal = document.getElementById("size-guide-modal");
        var sizeBackdrop = document.getElementById("size-guide-backdrop");
        var sizeClose = document.getElementById("size-modal-close");
        var sizeTriggers = document.querySelectorAll("[data-open-size-guide]");
        var sizeLastTrigger = null;

        function openSizeModal(trigger) {
            if (!sizeModal) return;
            sizeLastTrigger = trigger || null;
            sizeModal.hidden = false;
            if (sizeBackdrop) sizeBackdrop.classList.add("is-open");
            requestAnimationFrame(function () {
                sizeModal.classList.add("is-open");
            });
            document.body.classList.add("menu-open");
            if (sizeClose) sizeClose.focus();
        }

        function closeSizeModal() {
            if (!sizeModal || sizeModal.hidden) return;
            sizeModal.classList.remove("is-open");
            if (sizeBackdrop) sizeBackdrop.classList.remove("is-open");
            document.body.classList.remove("menu-open");
            setTimeout(function () {
                sizeModal.hidden = true;
            }, prefersReducedMotion() ? 0 : 250);
            if (sizeLastTrigger && typeof sizeLastTrigger.focus === "function") {
                sizeLastTrigger.focus();
            }
        }

        sizeTriggers.forEach(function (btn) {
            btn.addEventListener("click", function (event) {
                event.preventDefault();
                openSizeModal(btn);
            });
        });
        if (sizeClose) sizeClose.addEventListener("click", closeSizeModal);
        if (sizeBackdrop) sizeBackdrop.addEventListener("click", closeSizeModal);

        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape") {
                if (zoomModal && !zoomModal.hidden) closeZoomModal();
                if (sizeModal && !sizeModal.hidden) closeSizeModal();
            }
        });

        var catLabel = document.getElementById("product-category");
        var nameEl = document.getElementById("product-name");
        var priceEl = document.getElementById("product-price");
        var btnPriceEl = document.getElementById("button-price");
        var descEl = document.getElementById("product-description");
        var colorEl = document.getElementById("product-color-label");
        var fitNoteEl = document.getElementById("product-fit-note");
        var modalFitEl = document.getElementById("size-modal-fit");

        if (catLabel) catLabel.textContent = product.drop + " / " + product.categoryLabel;
        if (nameEl) nameEl.textContent = product.name;
        if (priceEl) priceEl.textContent = formatPrice(product.price);
        if (btnPriceEl) btnPriceEl.textContent = formatPrice(product.price);
        if (descEl) descEl.textContent = product.description;
        if (colorEl) colorEl.textContent = product.colorLabel;
        if (fitNoteEl && product.fitNote) fitNoteEl.textContent = product.fitNote;
        if (modalFitEl && product.fitNote) {
            modalFitEl.textContent = product.name + " — " + product.fitNote + " Exact verified centimetre/inch measurements are coming soon.";
        }

        var swatchesWrap = document.getElementById("pdp-colorway-swatches");
        if (swatchesWrap && products.length) {
            swatchesWrap.innerHTML = products.map(function (item) {
                var isCurrent = item.id === product.id;
                var shadeName = String(item.colorLabel || "").split("·")[0].trim() || item.name;
                return (
                    '<a href="product.html?id=' + encodeURIComponent(item.id) + '" class="pdp-swatch-link' + (isCurrent ? " is-current" : "") + '"' + (isCurrent ? ' aria-current="page"' : "") + ">" +
                    '  <span class="pdp-swatch-dot" style="background:' + getProductShadeHex(item) + ';" aria-hidden="true"></span>' +
                    "  <span>" + escapeHTML(shadeName) + "</span>" +
                    "</a>"
                );
            }).join("");
        }

        // Dynamic Product Schema.org JSON-LD
        var existingSchema = document.getElementById("aestylia-product-schema");
        if (existingSchema) existingSchema.remove();
        var schemaScript = document.createElement("script");
        schemaScript.id = "aestylia-product-schema";
        schemaScript.type = "application/ld+json";
        schemaScript.textContent = JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Product",
            "name": product.name,
            "description": product.description,
            "sku": product.id.toUpperCase(),
            "brand": { "@type": "Brand", "name": "AESTYLIA" },
            "offers": {
                "@type": "Offer",
                "priceCurrency": "INR",
                "price": String(product.price),
                "availability": "https://schema.org/InStock"
            }
        });
        document.head.appendChild(schemaScript);

        // Mobile Sticky Purchase Bar
        var mobileBarTitle = document.getElementById("pdp-mobile-title");
        var mobileBarPrice = document.getElementById("pdp-mobile-price");
        var mobileBarAdd = document.getElementById("pdp-mobile-add");
        if (mobileBarTitle) mobileBarTitle.textContent = product.name;
        if (mobileBarPrice) mobileBarPrice.textContent = formatPrice(product.price);

        // Fit Preference Recommender inside Size Guide Modal
        var fitHeight = document.getElementById("fit-height-select");
        var fitPref = document.getElementById("fit-pref-select");
        var fitRecLabel = document.getElementById("fit-rec-size");
        var fitRecApply = document.getElementById("fit-rec-apply");
        var recommendedSize = "M";

        function computeFitRecommendation() {
            var h = fitHeight ? fitHeight.value : "170-177";
            var pref = fitPref ? fitPref.value : "regular";
            var baseIdx = 1; // M
            if (h === "under-165") baseIdx = 0;
            else if (h === "165-171") baseIdx = 1;
            else if (h === "172-179") baseIdx = 2;
            else if (h === "180-plus") baseIdx = 3;

            if (pref === "relaxed" && product.fitType !== "oversized") {
                baseIdx = Math.min(3, baseIdx + 1);
            } else if (pref === "clean" && product.fitType === "oversized") {
                baseIdx = Math.max(0, baseIdx - 1);
            }
            var map = ["S", "M", "L", "XL"];
            recommendedSize = map[baseIdx] || "M";
            if (fitRecLabel) fitRecLabel.textContent = recommendedSize;
            if (fitRecApply) fitRecApply.textContent = "SELECT SIZE " + recommendedSize;
        }
        if (fitHeight) fitHeight.addEventListener("change", computeFitRecommendation);
        if (fitPref) fitPref.addEventListener("change", computeFitRecommendation);
        computeFitRecommendation();

        // Track Recently Viewed & render shelf excluding current product
        trackRecentlyViewed(product.id);
        renderRecentlyViewedSection(product.id);

        // Quantity selector on PDP
        var qtyDec = document.getElementById("product-qty-dec");
        var qtyInc = document.getElementById("product-qty-inc");
        var qtyVal = document.getElementById("product-qty-value");

        function updateProductQtyUI(animatePop) {
            if (qtyVal) {
                qtyVal.textContent = String(selectedQty);
                if (animatePop && !prefersReducedMotion()) {
                    qtyVal.classList.remove("is-popped");
                    void qtyVal.offsetWidth;
                    qtyVal.classList.add("is-popped");
                }
            }
            if (qtyDec) qtyDec.disabled = selectedQty <= 1;
            if (qtyInc) qtyInc.disabled = selectedQty >= 10;
            var latestPriceEl = document.getElementById("button-price");
            if (latestPriceEl) latestPriceEl.textContent = formatPrice(product.price * selectedQty);
            if (mobileBarPrice) mobileBarPrice.textContent = formatPrice(product.price * selectedQty);
        }

        if (qtyDec) {
            qtyDec.addEventListener("click", function () {
                if (selectedQty > 1) {
                    selectedQty -= 1;
                    updateProductQtyUI(true);
                }
            });
        }

        if (qtyInc) {
            qtyInc.addEventListener("click", function () {
                if (selectedQty < 10) {
                    selectedQty += 1;
                    updateProductQtyUI(true);
                }
            });
        }

        var messageEl = document.getElementById("product-message");
        var sizeGroup = document.getElementById("size-options");
        var sizeButtons = document.querySelectorAll(".size-button");

        function applySelectedSize(targetSize) {
            sizeButtons.forEach(function (btn) {
                var match = (btn.dataset.size || "") === targetSize;
                btn.classList.toggle("selected", match);
                btn.setAttribute("aria-pressed", match ? "true" : "false");
            });
            selectedSize = targetSize;
            if (sizeGroup) sizeGroup.classList.remove("has-error");
            if (messageEl) {
                messageEl.className = "product-message";
                messageEl.textContent = "Selected size: " + selectedSize;
            }
        }

        sizeButtons.forEach(function (button) {
            button.addEventListener("click", function () {
                applySelectedSize(button.dataset.size || "");
            });
        });

        if (fitRecApply) {
            fitRecApply.addEventListener("click", function () {
                applySelectedSize(recommendedSize);
                closeSizeModal();
                showToast("FIT RECOMMENDED", product.name + " — SIZE " + recommendedSize);
            });
        }

        var addBtn = document.getElementById("add-to-bag");
        var pdpWishlistBtn = document.getElementById("product-wishlist-btn");
        if (pdpWishlistBtn) {
            pdpWishlistBtn.setAttribute("data-wishlist-id", product.id);
            refreshWishlistButtons();
        }
        var pdpShareBtn = document.getElementById("pdp-share-btn");
        if (pdpShareBtn) {
            pdpShareBtn.addEventListener("click", function () {
                var shareUrl = window.location.href;
                if (navigator.share) {
                    navigator.share({
                        title: product.name + " | AESTYLIA",
                        text: product.description,
                        url: shareUrl
                    }).catch(function () {
                        // User cancelled share sheet
                    });
                } else if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                    navigator.clipboard.writeText(shareUrl).then(function () {
                        showToast("PIECE LINK COPIED", product.name + " URL ready to share.");
                    }).catch(function () {
                        showToast("SHARE LINK READY", product.name);
                    });
                } else {
                    showToast("SHARE LINK READY", product.name);
                }
            });
        }
        renderStyleRecommendations([product.id]);
        function handleProductAddToBag(triggerBtn) {
            if (!selectedSize) {
                if (sizeGroup) sizeGroup.classList.add("has-error");
                if (messageEl) {
                    messageEl.className = "product-message is-error";
                    messageEl.textContent = "Please select a size (S, M, L, or XL) before adding to your bag.";
                }
                if (sizeGroup && typeof sizeGroup.scrollIntoView === "function") {
                    sizeGroup.scrollIntoView({ behavior: "smooth", block: "center" });
                }
                if (sizeButtons[0]) sizeButtons[0].focus();
                return;
            }

            addItemToBag(product.id, selectedSize, selectedQty);
            flashAddedButton(triggerBtn || addBtn, "ADDED TO BAG ✓", function () {
                updateProductQtyUI(false);
            });

            if (messageEl) {
                messageEl.className = "product-message is-success";
                var qtyLabel = selectedQty > 1 ? " × " + selectedQty : "";
                messageEl.innerHTML =
                    "Added " + product.name + " (Size " + selectedSize + qtyLabel + ") to your bag. " +
                    '<a href="cart.html" class="inline-bag-link">View Bag ↗</a>';
            }
            if (typeof window._aestyliaOpenBagDrawer === "function") {
                window._aestyliaOpenBagDrawer(triggerBtn || addBtn);
            }
        }
        if (addBtn) {
            addBtn.addEventListener("click", function () {
                handleProductAddToBag(addBtn);
            });
        }
        if (mobileBarAdd) {
            mobileBarAdd.addEventListener("click", function () {
                handleProductAddToBag(mobileBarAdd);
            });
        }

        function setAccordionState(trigger, panel, expand, instant) {
            if (!panel) return;
            trigger.setAttribute("aria-expanded", expand ? "true" : "false");

            if (panel._anim) {
                panel._anim.cancel();
                panel._anim = null;
            }

            if (instant || prefersReducedMotion() || typeof panel.animate !== "function") {
                panel.hidden = !expand;
                panel.style.overflow = "";
                return;
            }

            if (expand) {
                panel.hidden = false;
                var targetHeight = panel.scrollHeight;
                panel.style.overflow = "hidden";
                var openAnim = panel.animate(
                    [
                        { height: "0px", opacity: 0 },
                        { height: targetHeight + "px", opacity: 1 }
                    ],
                    { duration: 280, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
                );
                panel._anim = openAnim;
                openAnim.onfinish = function () {
                    panel.style.overflow = "";
                    panel._anim = null;
                };
                openAnim.oncancel = function () {
                    panel.style.overflow = "";
                };
            } else {
                var startHeight = panel.scrollHeight;
                panel.style.overflow = "hidden";
                var closeAnim = panel.animate(
                    [
                        { height: startHeight + "px", opacity: 1 },
                        { height: "0px", opacity: 0 }
                    ],
                    { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
                );
                panel._anim = closeAnim;
                closeAnim.onfinish = function () {
                    panel.hidden = true;
                    panel.style.overflow = "";
                    panel._anim = null;
                };
                closeAnim.oncancel = function () {
                    panel.style.overflow = "";
                };
            }
        }

        // Accordion toggles
        document.querySelectorAll(".accordion-trigger").forEach(function (trigger) {
            trigger.addEventListener("click", function () {
                var expanded = trigger.getAttribute("aria-expanded") === "true";
                var panelId = trigger.getAttribute("aria-controls");
                var panel = panelId ? document.getElementById(panelId) : null;
                setAccordionState(trigger, panel, !expanded, false);
            });
        });

        // Open Size Guide accordion if jumped via #size-guide
        if (window.location.hash === "#size-guide") {
            var sgTrigger = document.querySelector('#size-guide .accordion-trigger');
            var sgPanel = document.getElementById("panel-size");
            if (sgTrigger && sgPanel) {
                setAccordionState(sgTrigger, sgPanel, true, true);
            }
        }

        // Related products (other 2 items)
        var relatedContainer = document.getElementById("related-products");
        if (relatedContainer) {
            var related = products.filter(function (item) {
                return item.id !== product.id;
            });
            relatedContainer.innerHTML = related.map(renderProductCardHTML).join("");
        }
    }

    /* ----------------------------------------------------------
       CART PAGE: BAG, PROMO CODE, 3-STEP CHECKOUT & ORDER CONFIRMATION
    ---------------------------------------------------------- */
    function initCartPage() {
        var container = document.getElementById("cart-products");
        if (!container) return;

        var subtotalEl = document.getElementById("subtotal");
        var totalEl = document.getElementById("total");
        var itemsCountEl = document.getElementById("summary-items-count");
        var checkoutBtn = document.getElementById("checkout-button");
        var checkoutNote = document.getElementById("checkout-feedback");

        var promoInput = document.getElementById("cart-promo-input");
        var promoApplyBtn = document.getElementById("cart-promo-apply");
        var promoFeedback = document.getElementById("cart-promo-feedback");
        var discountRow = document.getElementById("cart-discount-row");
        var discountAmountEl = document.getElementById("cart-discount-amount");

        var checkoutPanel = document.getElementById("checkout-panel");
        var confirmationCard = document.getElementById("order-confirmation-card");
        var cartLayout = document.getElementById("cart-main-layout");
        var activeStep = 1;

        function renderCart() {
            var bag = getBag();
            updateBagBadges(bag);

            if (bag.length === 0) {
                container.innerHTML =
                    '<div class="empty-cart">' +
                    '  <img src="assets/logos/aestylia-monogram.svg" alt="" class="empty-cart-mark" aria-hidden="true" width="48" height="48">' +
                    '  <p class="eyebrow">EMPTY SELECTION</p>' +
                    "  <h2>YOUR BAG IS EMPTY.</h2>" +
                    "  <p>Explore DROP 001 to find a piece that reflects your perspective.</p>" +
                    '  <a href="shop.html" class="btn btn-primary" data-magnetic>EXPLORE THE COLLECTION <span class="btn-arrow" aria-hidden="true">↗</span></a>' +
                    "</div>";
                if (checkoutPanel) checkoutPanel.hidden = true;
            } else {
                container.innerHTML = bag.map(function (item, index) {
                    var product = getProductById(item.id);
                    var imageSrc = product ? product.image : "assets/images/product-core.webp";
                    var imageAlt = product ? product.imageAlt : item.name;
                    var categoryLabel = product ? product.collectionLabel : "DROP 001";
                    var qty = Math.max(1, Number(item.quantity) || 1);
                    var lineTotal = Number(item.price) * qty;
                    var decDisabled = qty <= 1 ? " disabled" : "";

                    return (
                        '<article class="cart-item" data-item-id="' + item.id + '" data-item-size="' + item.size + '">' +
                        '  <a href="product.html?id=' + encodeURIComponent(item.id) + '" class="cart-item-media">' +
                        '    <img src="' + imageSrc + '" alt="' + escapeHTML(imageAlt) + '">' +
                        "  </a>" +
                        '  <div class="cart-item-details">' +
                        '    <div class="cart-item-top">' +
                        "      <div>" +
                        '        <p class="cart-item-cat">' + escapeHTML(categoryLabel) + "</p>" +
                        '        <h3><a href="product.html?id=' + encodeURIComponent(item.id) + '">' + escapeHTML(item.name) + "</a></h3>" +
                        '        <p class="cart-item-size">SIZE: <strong>' + escapeHTML(item.size) + "</strong></p>" +
                        "      </div>" +
                        '      <strong class="cart-item-line-price">' + formatPrice(lineTotal) + "</strong>" +
                        "    </div>" +
                        '    <div class="cart-item-actions">' +
                        '      <div class="qty-stepper" aria-label="Quantity for ' + escapeHTML(item.name) + " size " + escapeHTML(item.size) + '">' +
                        '        <button type="button" class="qty-btn" data-action="decrease" data-index="' + index + '" aria-label="Decrease quantity"' + decDisabled + ">−</button>" +
                        '        <span class="qty-value" aria-live="polite">' + qty + "</span>" +
                        '        <button type="button" class="qty-btn" data-action="increase" data-index="' + index + '" aria-label="Increase quantity">+</button>' +
                        "      </div>" +
                        '      <span class="unit-price-note">' + formatPrice(item.price) + " each</span>" +
                        '      <div class="cart-item-subactions">' +
                        '        <button type="button" class="save-for-later-btn" data-save-later="' + escapeHTML(item.id) + '" data-item-size="' + escapeHTML(item.size) + '">MOVE TO WISHLIST</button>' +
                        '        <button type="button" class="remove-item" data-index="' + index + '" data-item-id="' + item.id + '" data-item-size="' + item.size + '">REMOVE</button>' +
                        "      </div>" +
                        "    </div>" +
                        "  </div>" +
                        "</article>"
                    );
                }).join("");
            }

            var totalQty = getBagCount(bag);
            var totals = evaluateBagTotals(bag);

            if (itemsCountEl) {
                itemsCountEl.textContent = String(totalQty) + (totalQty === 1 ? " item" : " items");
            }
            if (subtotalEl) subtotalEl.textContent = formatPrice(totals.subtotal);
            if (discountRow && discountAmountEl) {
                if (totals.discountAmount > 0) {
                    discountRow.hidden = false;
                    discountAmountEl.textContent = "−" + formatPrice(totals.discountAmount);
                } else {
                    discountRow.hidden = true;
                    discountAmountEl.textContent = "−₹0";
                }
            }
            if (totalEl) totalEl.textContent = formatPrice(totals.total);

            if (promoInput && getActivePromoCode() && !promoInput.value) {
                promoInput.value = getActivePromoCode();
            }

            if (checkoutBtn) {
                checkoutBtn.disabled = bag.length === 0;
            }

            renderRecentLocalOrders();
        }

        function renderRecentLocalOrders() {
            var recentSection = document.getElementById("cart-recent-orders");
            var recentGrid = document.getElementById("cart-recent-grid");
            if (!recentSection || !recentGrid) return;

            var list = [];
            try {
                list = JSON.parse(localStorage.getItem(LOCAL_ORDERS_KEY) || "[]");
                if (!Array.isArray(list)) list = [];
            } catch (err) {
                list = [];
            }

            if (!list.length) {
                recentSection.hidden = true;
                recentGrid.innerHTML = "";
                return;
            }

            recentSection.hidden = false;
            recentGrid.innerHTML = list.slice(0, 4).map(function (ord, idx) {
                var orderNum = escapeHTML(ord.order_number || "AE-LOCAL");
                return (
                    '<article class="cart-recent-card">' +
                    '  <div class="acct-order-top">' +
                    "    <strong>#" + orderNum + "</strong>" +
                    '    <span class="eyebrow">' + escapeHTML(String(ord.status || "pending").toUpperCase()) + "</span>" +
                    "  </div>" +
                    '  <p style="font-size:12px; color:var(--grey);">' + escapeHTML(ord.created_at_display || "Recorded on device") + "</p>" +
                    '  <p style="font-size:13px;">' + escapeHTML(ord.items_summary || "") + "</p>" +
                    '  <p class="tabular" style="font-size:14px; font-weight:600;">Total: ' + formatPrice(ord.total || 0) + "</p>" +
                    '  <div class="cart-recent-actions">' +
                    '    <button type="button" class="btn btn-primary acct-btn-sm" data-local-reorder="' + idx + '">REORDER TO BAG</button>' +
                    '    <button type="button" class="btn btn-outline-dark acct-btn-sm" data-local-download="' + idx + '">DOWNLOAD .TXT</button>' +
                    '    <a href="contact.html?order=' + encodeURIComponent(ord.order_number || "") + '" class="btn btn-outline-dark acct-btn-sm">SUPPORT</a>' +
                    "  </div>" +
                    "</article>"
                );
            }).join("");

            recentGrid.onclick = function (event) {
                if (!(event.target instanceof Element)) return;
                var reorderBtn = event.target.closest("[data-local-reorder]");
                if (reorderBtn) {
                    var rIdx = Number(reorderBtn.getAttribute("data-local-reorder"));
                    var ord = list[rIdx];
                    if (ord) reorderSummaryToBag(ord.items_summary || "", ord.items);
                    return;
                }
                var dlBtn = event.target.closest("[data-local-download]");
                if (dlBtn && window.AESTYLIA_PAYMENT) {
                    var dIdx = Number(dlBtn.getAttribute("data-local-download"));
                    if (list[dIdx]) window.AESTYLIA_PAYMENT.downloadOrderSummaryText(list[dIdx]);
                }
            };
        }

        if (promoApplyBtn && promoInput) {
            promoApplyBtn.addEventListener("click", function () {
                var code = promoInput.value.trim().toUpperCase();
                var bag = getBag();
                var res = evaluateBagTotals(bag, code);
                if (res.promo.valid) {
                    setActivePromoCode(res.promo.code);
                    if (promoFeedback) {
                        promoFeedback.className = "promo-feedback";
                        promoFeedback.textContent = res.promo.message;
                    }
                } else {
                    setActivePromoCode("");
                    if (promoFeedback) {
                        promoFeedback.className = "promo-feedback is-error";
                        promoFeedback.textContent = res.promo.message || "Enter a valid promo code.";
                    }
                }
                renderCart();
            });
        }

        container.addEventListener("click", function (event) {
            var target = event.target;
            if (!(target instanceof Element)) return;

            var qtyBtn = target.closest(".qty-btn");
            if (qtyBtn) {
                var idx = Number(qtyBtn.getAttribute("data-index"));
                var action = qtyBtn.getAttribute("data-action");
                var bag = getBag();
                if (!bag[idx]) return;

                if (action === "increase") {
                    bag[idx].quantity += 1;
                } else if (action === "decrease" && bag[idx].quantity > 1) {
                    bag[idx].quantity -= 1;
                }
                saveBag(bag);
                renderCart();

                if (!prefersReducedMotion()) {
                    var updatedRow = container.querySelectorAll(".cart-item")[idx];
                    var valEl = updatedRow ? updatedRow.querySelector(".qty-value") : null;
                    if (valEl) {
                        valEl.classList.remove("is-popped");
                        void valEl.offsetWidth;
                        valEl.classList.add("is-popped");
                    }
                }
                return;
            }

            var saveLaterBtn = target.closest("[data-save-later]");
            if (saveLaterBtn) {
                var slId = saveLaterBtn.getAttribute("data-save-later");
                var slSize = saveLaterBtn.getAttribute("data-item-size");
                if (slId && !isWishlisted(slId)) {
                    var wl = getGuestWishlist();
                    wl.push(slId);
                    saveGuestWishlist(wl);
                    window.dispatchEvent(new CustomEvent("aestylia:wishlist-toggle", {
                        detail: { productId: slId, saved: true }
                    }));
                }
                var currentBag = getBag();
                var removedEntry = null;
                var kept = [];
                currentBag.forEach(function (entry) {
                    if (!removedEntry && entry.id === slId && entry.size === slSize) {
                        removedEntry = entry;
                    } else {
                        kept.push(entry);
                    }
                });
                saveBag(kept);
                renderCart();
                if (removedEntry) {
                    showToast("MOVED TO WISHLIST", removedEntry.name);
                }
                return;
            }

            var removeBtn = target.closest(".remove-item");
            if (removeBtn) {
                var itemRow = removeBtn.closest(".cart-item");
                if (itemRow && itemRow.classList.contains("is-removing")) return;

                var itemId = removeBtn.getAttribute("data-item-id");
                var itemSize = removeBtn.getAttribute("data-item-size");

                function commitRemoval() {
                    var updated = getBag();
                    var removedItem = null;
                    var nextBag = [];
                    updated.forEach(function (entry) {
                        if (!removedItem && entry.id === itemId && entry.size === itemSize) {
                            removedItem = entry;
                        } else {
                            nextBag.push(entry);
                        }
                    });
                    saveBag(nextBag);
                    renderCart();
                    if (removedItem) {
                        showToast("REMOVED FROM BAG", removedItem.name + " — SIZE " + removedItem.size);
                    }
                }

                if (itemRow && !prefersReducedMotion()) {
                    itemRow.classList.add("is-removing");
                    setTimeout(commitRemoval, 210);
                } else {
                    commitRemoval();
                }
            }
        });

        function showCheckoutStep(stepNum) {
            activeStep = stepNum;
            document.querySelectorAll("[data-checkout-step-pill]").forEach(function (pill) {
                var s = Number(pill.getAttribute("data-checkout-step-pill"));
                pill.classList.toggle("is-active", s === stepNum);
            });
            document.querySelectorAll("[data-checkout-step-body]").forEach(function (body) {
                var s = Number(body.getAttribute("data-checkout-step-body"));
                body.hidden = s !== stepNum;
            });
        }

        async function hydrateCheckoutFromAccount() {
            var nameIn = document.getElementById("co-name");
            var emailIn = document.getElementById("co-email");
            var phoneIn = document.getElementById("co-phone");
            var line1In = document.getElementById("co-address1");
            var cityIn = document.getElementById("co-city");
            var stateIn = document.getElementById("co-state");
            var pinIn = document.getElementById("co-postal");
            var picker = document.getElementById("co-saved-addresses");

            if (window.AESTYLIA_ACCOUNT) {
                var st = window.AESTYLIA_ACCOUNT.getAuthState();
                if (nameIn && !nameIn.value && st.name) nameIn.value = st.name;
                if (emailIn && !emailIn.value && st.email) emailIn.value = st.email;

                if (st.verified && picker) {
                    var addresses = await window.AESTYLIA_ACCOUNT.getAddresses();
                    if (addresses && addresses.length) {
                        picker.innerHTML = addresses.map(function (addr, idx) {
                            return '<button type="button" class="checkout-addr-chip' + (idx === 0 ? " is-active" : "") + '" data-addr-idx="' + idx + '">' + escapeHTML(addr.label || "Saved Address") + "</button>";
                        }).join("");
                        picker.hidden = false;

                        function applyAddr(addr) {
                            if (!addr) return;
                            if (nameIn && addr.full_name) nameIn.value = addr.full_name;
                            if (phoneIn && addr.phone) phoneIn.value = addr.phone;
                            if (line1In && addr.address_line_1) line1In.value = addr.address_line_1 + (addr.address_line_2 ? ", " + addr.address_line_2 : "");
                            if (cityIn && addr.city) cityIn.value = addr.city;
                            if (stateIn && addr.state) stateIn.value = addr.state;
                            if (pinIn && addr.postal_code) pinIn.value = addr.postal_code;
                        }
                        applyAddr(addresses[0]);

                        picker.onclick = function (e) {
                            if (!(e.target instanceof Element)) return;
                            var chip = e.target.closest("[data-addr-idx]");
                            if (!chip) return;
                            var aIdx = Number(chip.getAttribute("data-addr-idx"));
                            picker.querySelectorAll(".checkout-addr-chip").forEach(function (c) {
                                c.classList.toggle("is-active", c === chip);
                            });
                            applyAddr(addresses[aIdx]);
                        };
                    }
                }
            }
        }

        if (checkoutBtn && checkoutPanel) {
            checkoutBtn.addEventListener("click", function () {
                if (!getBag().length) return;
                checkoutPanel.hidden = false;
                showCheckoutStep(1);
                hydrateCheckoutFromAccount();
                if (typeof checkoutPanel.scrollIntoView === "function") {
                    checkoutPanel.scrollIntoView({ behavior: "smooth", block: "start" });
                }
            });
        }

        var coStep1Next = document.getElementById("co-step1-next");
        var coStep2Back = document.getElementById("co-step2-back");
        var coStep2Next = document.getElementById("co-step2-next");
        var coStep3Back = document.getElementById("co-step3-back");
        var coPlaceOrder = document.getElementById("co-place-order");
        var coStepError = document.getElementById("co-step-error");

        function readShippingForm() {
            return {
                name: (document.getElementById("co-name") || {}).value ? document.getElementById("co-name").value.trim() : "",
                email: (document.getElementById("co-email") || {}).value ? document.getElementById("co-email").value.trim() : "",
                phone: (document.getElementById("co-phone") || {}).value ? document.getElementById("co-phone").value.trim() : "",
                address1: (document.getElementById("co-address1") || {}).value ? document.getElementById("co-address1").value.trim() : "",
                city: (document.getElementById("co-city") || {}).value ? document.getElementById("co-city").value.trim() : "",
                state: (document.getElementById("co-state") || {}).value ? document.getElementById("co-state").value.trim() : "",
                postal: (document.getElementById("co-postal") || {}).value ? document.getElementById("co-postal").value.trim() : "",
                country: (document.getElementById("co-country") || {}).value ? document.getElementById("co-country").value.trim() : "India"
            };
        }

        if (coStep1Next) {
            coStep1Next.addEventListener("click", function () {
                var f = readShippingForm();
                if (f.name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email) || f.phone.length < 6 || f.address1.length < 4 || f.city.length < 2 || f.state.length < 2 || f.postal.length < 3) {
                    if (coStepError) {
                        coStepError.hidden = false;
                        coStepError.textContent = "Please complete all required delivery details cleanly before continuing.";
                    }
                    return;
                }
                if (coStepError) coStepError.hidden = true;

                var reviewEl = document.getElementById("co-review-summary");
                if (reviewEl) {
                    var bag = getBag();
                    var totals = evaluateBagTotals(bag);
                    var itemsList = bag.map(function (i) {
                        return escapeHTML(i.name + " (Size " + i.size + " × " + i.quantity + ") — " + formatPrice(i.price * i.quantity));
                    }).join("<br>");
                    reviewEl.innerHTML =
                        "<p><strong>Recipient:</strong> " + escapeHTML(f.name) + " · " + escapeHTML(f.phone) + " · " + escapeHTML(f.email) + "</p>" +
                        '<p style="margin-top:6px;"><strong>Delivery:</strong> ' + escapeHTML(f.address1 + ", " + f.city + ", " + f.state + " " + f.postal + ", " + f.country) + "</p>" +
                        '<p style="margin-top:12px;"><strong>Selection:</strong><br>' + itemsList + "</p>" +
                        '<p style="margin-top:10px;"><strong>Order Total:</strong> ' + formatPrice(totals.total) + (totals.discountAmount > 0 ? " (Promo " + escapeHTML(totals.promo.code) + " applied)" : "") + " · Inclusive of all taxes</p>";
                }
                showCheckoutStep(2);
            });
        }
        if (coStep2Back) coStep2Back.addEventListener("click", function () { showCheckoutStep(1); });
        if (coStep2Next) coStep2Next.addEventListener("click", function () { showCheckoutStep(3); });
        if (coStep3Back) coStep3Back.addEventListener("click", function () { showCheckoutStep(2); });

        if (coPlaceOrder) {
            coPlaceOrder.addEventListener("click", async function () {
                var bag = getBag();
                if (!bag.length) return;
                var f = readShippingForm();
                var totals = evaluateBagTotals(bag);
                var methodInput = document.querySelector('input[name="co-payment-method"]:checked');
                var method = methodInput ? methodInput.value : "whatsapp_inquiry";

                var paymentSvc = window.AESTYLIA_PAYMENT;
                var orderNum = paymentSvc ? paymentSvc.generateOrderNumber() : ("AE-" + new Date().getFullYear() + "-" + Math.random().toString(36).slice(2, 8).toUpperCase());

                var itemsSummary = bag.map(function (i) {
                    return i.name + " (Size " + i.size + " × " + i.quantity + ")";
                }).join(", ");
                var formattedAddress = [f.address1, f.city, f.state, f.postal, f.country].filter(Boolean).join(", ");

                var orderPayload = {
                    order_number: orderNum,
                    status: "pending",
                    payment_method: method,
                    subtotal: Math.round(totals.subtotal),
                    discount_amount: Math.round(totals.discountAmount),
                    total: Math.round(totals.total),
                    promo_code: totals.promo && totals.promo.valid ? totals.promo.code : "",
                    currency: "₹",
                    items_count: getBagCount(bag),
                    items_summary: itemsSummary,
                    shipping_name: f.name,
                    shipping_phone: f.phone,
                    shipping_email: f.email,
                    shipping_address: formattedAddress,
                    created_at_display: new Date().toLocaleString("en-IN")
                };

                if (method === "razorpay_pending" && (!paymentSvc || !paymentSvc.isRazorpayConfigured())) {
                    if (checkoutNote) {
                        checkoutNote.hidden = false;
                        checkoutNote.textContent = "Online card payment gateway is not configured yet. Real card details cannot be submitted here — please select Studio WhatsApp or Direct Email Order Request to confirm your order.";
                    }
                    showToast("GATEWAY NOT CONFIGURED", "Choose Studio WhatsApp or Email confirmation.");
                    return;
                } else if (method === "razorpay_pending" && paymentSvc && paymentSvc.isRazorpayConfigured()) {
                    try {
                        await paymentSvc.launchRazorpayCheckout(orderPayload);
                    } catch (err) {
                        if (checkoutNote) {
                            checkoutNote.hidden = false;
                            checkoutNote.textContent = err && err.message ? err.message : "Payment cancelled.";
                        }
                        return;
                    }
                }

                // Persist to Firestore when verified signed-in; store local fallback receipt for guest/demo
                var savedSource = "local";
                if (window.AESTYLIA_ACCOUNT) {
                    var cloudRes = await window.AESTYLIA_ACCOUNT.createOrder(orderPayload);
                    if (cloudRes && cloudRes.ok) savedSource = "firestore";
                }
                try {
                    var prevOrders = JSON.parse(localStorage.getItem(LOCAL_ORDERS_KEY) || "[]");
                    if (!Array.isArray(prevOrders)) prevOrders = [];
                    prevOrders.unshift(orderPayload);
                    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(prevOrders.slice(0, 20)));
                } catch (err) {
                    // Ignore storage quota error
                }

                saveBag([]);
                setActivePromoCode("");
                renderCart();

                if (cartLayout) cartLayout.hidden = true;
                if (confirmationCard) {
                    confirmationCard.hidden = false;
                    var idEl = document.getElementById("conf-order-id");
                    var dateEl = document.getElementById("conf-order-date");
                    var totalConfEl = document.getElementById("conf-order-total");
                    var methodConfEl = document.getElementById("conf-order-method");
                    var itemsConfEl = document.getElementById("conf-order-items");
                    var addrConfEl = document.getElementById("conf-order-address");
                    var syncNoteEl = document.getElementById("conf-sync-note");
                    var waLink = document.getElementById("conf-whatsapp-link");
                    var mailLink = document.getElementById("conf-email-link");
                    var dlBtn = document.getElementById("conf-download-btn");
                    var printBtn = document.getElementById("conf-print-btn");

                    if (idEl) idEl.textContent = orderPayload.order_number;
                    if (dateEl) dateEl.textContent = orderPayload.created_at_display;
                    if (totalConfEl) totalConfEl.textContent = formatPrice(orderPayload.total);
                    if (methodConfEl) methodConfEl.textContent = method.replace(/_/g, " ").toUpperCase();
                    if (itemsConfEl) itemsConfEl.textContent = orderPayload.items_summary;
                    if (addrConfEl) addrConfEl.textContent = orderPayload.shipping_name + " · " + orderPayload.shipping_phone + " — " + orderPayload.shipping_address;
                    if (syncNoteEl) {
                        syncNoteEl.textContent = savedSource === "firestore"
                            ? "Order saved to your verified AESTYLIA Account history (Pending Studio Confirmation)."
                            : "Order reference generated locally. Complete confirmation via Studio WhatsApp or Email below.";
                    }
                    if (waLink && paymentSvc) waLink.href = paymentSvc.buildWhatsAppOrderUrl(orderPayload);
                    if (mailLink && paymentSvc) mailLink.href = paymentSvc.buildEmailOrderUrl(orderPayload);
                    if (dlBtn && paymentSvc) {
                        dlBtn.onclick = function () {
                            paymentSvc.downloadOrderSummaryText(orderPayload);
                        };
                    }
                    if (printBtn) {
                        printBtn.onclick = function () {
                            window.print();
                        };
                    }
                }
                recordActivity("Order recorded", orderPayload.order_number + " · " + orderPayload.items_summary);
                showToast("ORDER RECORDED", orderPayload.order_number);
            });
        }

        window._aestyliaRenderCart = renderCart;
        renderCart();
    }

    /* ----------------------------------------------------------
       CONTACT HELP CENTRE: TOPICS, ORDER PREFILL, MAILTO & FAQ
    ---------------------------------------------------------- */
    function initContactForm() {
        var faqList = document.getElementById("support-faq-list");
        if (faqList) {
            faqList.addEventListener("click", function (event) {
                if (!(event.target instanceof Element)) return;
                var trigger = event.target.closest(".faq-trigger");
                if (!trigger) return;
                var expanded = trigger.getAttribute("aria-expanded") === "true";
                var panelId = trigger.getAttribute("aria-controls");
                var panel = panelId ? document.getElementById(panelId) : null;
                trigger.setAttribute("aria-expanded", expanded ? "false" : "true");
                if (panel) panel.hidden = expanded;
            });
        }

        var form = document.getElementById("contact-form");
        if (!form) return;

        var categorySelect = document.getElementById("contact-category");
        var orderRefInput = document.getElementById("contact-order-ref");
        var nameInput = document.getElementById("name");
        var emailInput = document.getElementById("email");
        var subjectInput = document.getElementById("subject");
        var messageInput = document.getElementById("message");
        var statusEl = document.getElementById("form-message");
        var mailtoLink = document.getElementById("contact-mailto-link");

        var params = new URLSearchParams(window.location.search);
        var orderParam = (params.get("order") || "").trim();
        if (orderParam) {
            if (categorySelect) categorySelect.value = "order-ref";
            if (orderRefInput) orderRefInput.value = orderParam;
            if (subjectInput && !subjectInput.value) {
                subjectInput.value = "Order Reference " + orderParam;
            }
        }

        function setFieldError(input, errorId, message) {
            var errEl = document.getElementById(errorId);
            if (input) {
                input.classList.toggle("is-invalid", Boolean(message));
                input.setAttribute("aria-invalid", message ? "true" : "false");
            }
            if (errEl) {
                errEl.textContent = message || "";
            }
        }

        function validateEmail(value) {
            return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
        }

        [
            { input: nameInput, errId: "error-name" },
            { input: emailInput, errId: "error-email" },
            { input: subjectInput, errId: "error-subject" },
            { input: messageInput, errId: "error-message" }
        ].forEach(function (field) {
            if (!field.input) return;
            field.input.addEventListener("input", function () {
                setFieldError(field.input, field.errId, "");
            });
        });

        form.addEventListener("submit", function (event) {
            event.preventDefault();

            var valid = true;
            var nameVal = nameInput ? nameInput.value.trim() : "";
            var emailVal = emailInput ? emailInput.value.trim() : "";
            var subjectVal = subjectInput ? subjectInput.value.trim() : "";
            var messageVal = messageInput ? messageInput.value.trim() : "";
            var topicVal = categorySelect ? categorySelect.options[categorySelect.selectedIndex].text : "General";
            var orderRefVal = orderRefInput ? orderRefInput.value.trim() : "";

            if (nameVal.length < 2) {
                setFieldError(nameInput, "error-name", "Please enter your name (at least 2 characters).");
                valid = false;
            } else {
                setFieldError(nameInput, "error-name", "");
            }

            if (!validateEmail(emailVal)) {
                setFieldError(emailInput, "error-email", "Please enter a valid email address.");
                valid = false;
            } else {
                setFieldError(emailInput, "error-email", "");
            }

            if (subjectVal.length < 3) {
                setFieldError(subjectInput, "error-subject", "Please enter a short subject.");
                valid = false;
            } else {
                setFieldError(subjectInput, "error-subject", "");
            }

            if (messageVal.length < 10) {
                setFieldError(messageInput, "error-message", "Please enter a message of at least 10 characters.");
                valid = false;
            } else {
                setFieldError(messageInput, "error-message", "");
            }

            if (!valid) {
                if (mailtoLink) mailtoLink.hidden = true;
                if (statusEl) {
                    statusEl.className = "form-feedback is-error";
                    statusEl.textContent = "Please review the highlighted fields before continuing.";
                }
                return;
            }

            if (mailtoLink) {
                var mailBody = [
                    "Topic: " + topicVal,
                    orderRefVal ? "Order Reference: " + orderRefVal : "",
                    "From: " + nameVal + " (" + emailVal + ")",
                    "",
                    messageVal
                ].filter(Boolean).join("\n");
                mailtoLink.href = "mailto:hello@aestylia.com?subject=" + encodeURIComponent("[AESTYLIA] " + subjectVal) + "&body=" + encodeURIComponent(mailBody);
                mailtoLink.hidden = false;
            }

            if (statusEl) {
                statusEl.className = "form-feedback is-notice";
                statusEl.textContent =
                    "Form validated locally for " + nameVal + " (" + topicVal + "). Note: No live helpdesk server is connected yet; use 'PREPARE EMAIL DRAFT' above to open your email app.";
            }
        });
    }

    /* ----------------------------------------------------------
       SUBTLE REVEAL ANIMATIONS (RESPECTS REDUCED MOTION)
    ---------------------------------------------------------- */
    function initRevealAnimations() {
        var nodes = document.querySelectorAll(".reveal, .reveal-rule");
        if (!nodes.length) return;

        if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
            nodes.forEach(function (el) { el.classList.add("is-visible"); });
            return;
        }

        var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-visible");
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.02, rootMargin: "0px 0px 80px 0px" });

        nodes.forEach(function (el) {
            var delay = parseFloat(el.getAttribute("data-reveal-delay") || "");
            if (!isNaN(delay) && delay > 0) {
                el.style.transitionDelay = delay + "s";
            }
            observer.observe(el);
        });

        function revealInViewport() {
            var vh = window.innerHeight || document.documentElement.clientHeight;
            nodes.forEach(function (el) {
                if (el.classList.contains("is-visible")) return;
                var rect = el.getBoundingClientRect();
                if (rect.top < vh + 100 && rect.bottom > -60) {
                    el.classList.add("is-visible");
                    observer.unobserve(el);
                }
            });
        }

        window.addEventListener("scroll", revealInViewport, { passive: true });
        revealInViewport();
        setTimeout(revealInViewport, 400);
    }

    /* ----------------------------------------------------------
       TOAST NOTIFICATIONS
    ---------------------------------------------------------- */
    function showToast(title, message) {
        var stack = document.getElementById("toast-stack");
        if (!stack) return;

        var toast = document.createElement("div");
        toast.className = "toast";

        var copy = document.createElement("div");
        copy.className = "toast-copy";

        var titleEl = document.createElement("p");
        titleEl.className = "toast-title";
        titleEl.textContent = title;

        var msgEl = document.createElement("p");
        msgEl.className = "toast-msg";
        msgEl.textContent = message;

        copy.appendChild(titleEl);
        copy.appendChild(msgEl);
        toast.appendChild(copy);

        if (window.location.pathname.indexOf("cart.html") === -1 && title === "ADDED TO YOUR BAG") {
            var bagAction = document.createElement("a");
            bagAction.href = "cart.html";
            bagAction.className = "toast-action";
            bagAction.textContent = "VIEW BAG";
            toast.appendChild(bagAction);
        }

        var closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "toast-close";
        closeBtn.setAttribute("aria-label", "Close notification");
        closeBtn.textContent = "×";
        toast.appendChild(closeBtn);

        stack.appendChild(toast);

        var timer = setTimeout(dismiss, 3800);

        function dismiss() {
            clearTimeout(timer);
            toast.classList.add("is-leaving");
            setTimeout(function () {
                toast.remove();
            }, 300);
        }

        closeBtn.addEventListener("click", dismiss);
    }

    /* ----------------------------------------------------------
       SCROLL UI (HEADER COMPACT, PROGRESS SCALEX, PARALLAX, BACK TO TOP)
    ---------------------------------------------------------- */
    function initScrollUI() {
        var header = document.querySelector(".site-header");
        var progressBar = document.getElementById("scroll-progress-bar");
        var backToTop = document.getElementById("back-to-top");
        var parallaxImg = document.querySelector("[data-parallax-img]");
        var driftNodes = document.querySelectorAll("[data-scroll-drift]");
        var ticking = false;

        function update() {
            ticking = false;
            var scrollY = window.scrollY || window.pageYOffset;

            if (header) {
                header.classList.toggle("is-scrolled", scrollY > 16);
            }

            if (progressBar) {
                var height = document.documentElement.scrollHeight - window.innerHeight;
                var progress = height > 0 ? Math.min(1, Math.max(0, scrollY / height)) : 0;
                progressBar.style.transform = "scaleX(" + progress.toFixed(4) + ")";
            }

            if (backToTop) {
                backToTop.classList.toggle("is-visible", scrollY > 420);
            }

            if (parallaxImg && !prefersReducedMotion() && window.innerWidth > 860 && scrollY < 900) {
                var shift = Math.min(28, scrollY * 0.045);
                parallaxImg.style.transform = "translate3d(0, " + shift.toFixed(1) + "px, 0) scale(1.04)";
            }

            if (driftNodes.length) {
                if (prefersReducedMotion() || window.innerWidth <= 860) {
                    driftNodes.forEach(function (el) {
                        el.style.transform = "";
                    });
                } else {
                    var vh = window.innerHeight || document.documentElement.clientHeight;
                    driftNodes.forEach(function (el) {
                        var rect = el.getBoundingClientRect();
                        if (rect.bottom < -60 || rect.top > vh + 60) return;
                        var amount = parseFloat(el.getAttribute("data-scroll-drift") || "8") || 8;
                        var centerRatio = (rect.top + rect.height * 0.5 - vh * 0.5) / (vh * 0.5);
                        var clamped = Math.max(-1, Math.min(1, centerRatio));
                        var offset = (-clamped * amount).toFixed(1);
                        el.style.transform = "translate3d(0, " + offset + "px, 0)";
                    });
                }
            }
        }

        function onScroll() {
            if (!ticking) {
                ticking = true;
                requestAnimationFrame(update);
            }
        }

        window.addEventListener("scroll", onScroll, { passive: true });
        update();

        if (backToTop) {
            backToTop.addEventListener("click", function () {
                window.scrollTo({
                    top: 0,
                    behavior: prefersReducedMotion() ? "auto" : "smooth"
                });
            });
        }
    }

    /* ----------------------------------------------------------
       MAGNETIC CTA MICRO-INTERACTION (DESKTOP FINE POINTER ONLY)
    ---------------------------------------------------------- */
    function initMagneticButtons() {
        if (prefersReducedMotion()) return;
        if (!window.matchMedia || !window.matchMedia("(pointer: fine)").matches) return;

        var activeBtn = null;

        function resetActive() {
            if (activeBtn) {
                activeBtn.style.transform = "";
                activeBtn = null;
            }
        }

        document.addEventListener("mousemove", function (event) {
            if (!(event.target instanceof Element)) {
                resetActive();
                return;
            }
            var btn = event.target.closest("[data-magnetic]");
            if (activeBtn && activeBtn !== btn) {
                activeBtn.style.transform = "";
                activeBtn = null;
            }
            if (!btn || btn.hasAttribute("disabled")) return;

            activeBtn = btn;
            var rect = btn.getBoundingClientRect();
            var relX = event.clientX - (rect.left + rect.width / 2);
            var relY = event.clientY - (rect.top + rect.height / 2);
            var dx = Math.max(-6, Math.min(6, relX * 0.14));
            var dy = Math.max(-5, Math.min(5, relY * 0.14));
            btn.style.transform = "translate3d(" + dx.toFixed(1) + "px, " + dy.toFixed(1) + "px, 0)";
        });

        document.addEventListener("mouseleave", resetActive);
        document.addEventListener("blur", function (event) {
            if (event.target instanceof Element && event.target.matches("[data-magnetic]")) {
                event.target.style.transform = "";
            }
        }, true);
    }

    /* ----------------------------------------------------------
       RUNWAY CURTAIN PRE-LOADER (ACCESSIBLE SKIP INTRO + SESSION ONCE)
    ---------------------------------------------------------- */
    function initPageLoader() {
        var loader = document.getElementById("page-loader");
        if (!loader) return;

        var alreadySeen = false;
        try {
            alreadySeen = sessionStorage.getItem(LOADER_SESSION_KEY) === "1";
            sessionStorage.setItem(LOADER_SESSION_KEY, "1");
        } catch (err) {
            alreadySeen = false;
        }

        if (prefersReducedMotion() || alreadySeen) {
            if (loader.parentNode) loader.parentNode.removeChild(loader);
            return;
        }

        loader.innerHTML =
            '<div class="page-loader-inner">' +
            '  <svg class="page-loader-monogram" viewBox="0 0 64 64" fill="none" aria-hidden="true">' +
            '    <rect x="4" y="4" width="56" height="56" stroke="#EAE5DC" stroke-width="1.6"/>' +
            '    <path d="M15 44 L23 20 L27 20 L35 44 M17.5 36 H32.5" stroke="#EAE5DC" stroke-width="2" stroke-linecap="square"/>' +
            '    <path d="M40 20 H49 M40 20 V44 M40 31.5 H47.5 M40 44 H49" stroke="#EAE5DC" stroke-width="2" stroke-linecap="square"/>' +
            "  </svg>" +
            '  <img src="assets/logos/aestylia-logo-light.svg" alt="AESTYLIA" class="page-loader-mark">' +
            '  <p class="page-loader-tagline">STYLE BEYOND THE ORDINARY.</p>' +
            '  <div class="page-loader-bar" aria-hidden="true"><span></span></div>' +
            '  <button type="button" class="page-loader-skip" id="page-loader-skip">SKIP INTRO</button>' +
            "</div>";

        var dismissed = false;
        function dismissLoader() {
            if (dismissed) return;
            dismissed = true;
            loader.classList.add("is-leaving");
            setTimeout(function () {
                loader.classList.add("is-done");
                if (loader.parentNode) loader.parentNode.removeChild(loader);
            }, 420);
        }

        var skipBtn = document.getElementById("page-loader-skip");
        if (skipBtn) {
            skipBtn.addEventListener("click", dismissLoader);
        }

        setTimeout(dismissLoader, 1350);
    }

    /* ----------------------------------------------------------
       PAGE TRANSITIONS
    ---------------------------------------------------------- */
    function initPageTransitions() {
        var overlay = document.getElementById("page-transition");
        if (!overlay) return;

        if (prefersReducedMotion()) return;

        overlay.classList.add("no-anim", "is-active");
        requestAnimationFrame(function () {
            requestAnimationFrame(function () {
                overlay.classList.remove("no-anim");
                overlay.classList.remove("is-active");
            });
        });

        document.addEventListener("click", function (event) {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            if (!(event.target instanceof Element)) return;

            var link = event.target.closest("a[href]");
            if (!link) return;

            var href = link.getAttribute("href") || "";
            if (href.charAt(0) === "#" || href.indexOf(".html") === -1) return;
            if (link.target === "_blank" || link.hasAttribute("download")) return;
            if (link.hostname !== window.location.hostname) return;

            event.preventDefault();
            overlay.classList.add("is-active");
            setTimeout(function () {
                window.location.href = link.href;
            }, 230);
        });

        window.addEventListener("pageshow", function (event) {
            if (event.persisted) {
                overlay.classList.remove("is-active");
            }
        });
    }

    /* ----------------------------------------------------------
       PRODUCT QUICK VIEW MODAL
    ---------------------------------------------------------- */
    function initQuickView() {
        var modal = document.getElementById("quick-view");
        if (!modal) return;

        var backdrop = document.getElementById("quick-view-backdrop");
        var imageEl = document.getElementById("qv-image");
        var viewToggle = document.getElementById("qv-view-toggle");
        var categoryEl = document.getElementById("qv-category");
        var nameEl = document.getElementById("qv-name");
        var priceEl = document.getElementById("qv-price");
        var descEl = document.getElementById("qv-desc");
        var sizesEl = document.getElementById("qv-sizes");
        var messageEl = document.getElementById("qv-message");
        var addBtn = document.getElementById("qv-add");
        var viewBtn = document.getElementById("qv-view");
        var closeBtn = document.getElementById("qv-close");

        var currentProduct = null;
        var currentGallery = [];
        var selectedSize = "";
        var lastTrigger = null;

        function setMessage(text, tone) {
            if (!messageEl) return;
            messageEl.className = "qv-message" + (tone ? " is-" + tone : "");
            messageEl.textContent = text || "";
        }

        function setQuickViewMedia(idx) {
            var entry = currentGallery[idx] || currentGallery[0];
            if (!imageEl || !entry) return;
            imageEl.src = entry.src;
            imageEl.alt = entry.alt;

            if (viewToggle) {
                viewToggle.querySelectorAll(".qv-view-btn").forEach(function (btn, bIdx) {
                    btn.classList.toggle("is-active", bIdx === idx);
                });
            }
        }

        if (viewToggle) {
            viewToggle.addEventListener("click", function (event) {
                if (!(event.target instanceof Element)) return;
                var btn = event.target.closest("[data-qv-view]");
                if (!btn) return;
                setQuickViewMedia(Number(btn.getAttribute("data-qv-view")));
            });
        }

        function open(product, trigger) {
            currentProduct = product;
            trackRecentlyViewed(product.id);
            renderRecentlyViewedSection(document.getElementById("product-page") ? (new URLSearchParams(window.location.search).get("id") || "core") : null);
            selectedSize = "";
            lastTrigger = trigger || null;
            currentGallery = (product.gallery && product.gallery.length)
                ? product.gallery
                : [{ src: product.image, alt: product.imageAlt, label: "Studio" }];

            setQuickViewMedia(0);
            if (viewToggle) {
                viewToggle.hidden = currentGallery.length < 2;
            }

            if (categoryEl) categoryEl.textContent = product.drop + " / " + product.categoryLabel;
            if (nameEl) nameEl.textContent = product.name;
            if (priceEl) priceEl.textContent = formatPrice(product.price);
            if (descEl) descEl.textContent = product.description;
            if (viewBtn) viewBtn.href = "product.html?id=" + encodeURIComponent(product.id);
            var qvWishlistBtn = document.getElementById("qv-wishlist");
            if (qvWishlistBtn) {
                qvWishlistBtn.setAttribute("data-wishlist-id", product.id);
                refreshWishlistButtons();
            }
            setMessage("", null);

            if (sizesEl) {
                sizesEl.innerHTML = "";
                product.sizes.forEach(function (size) {
                    var btn = document.createElement("button");
                    btn.type = "button";
                    btn.className = "size-button";
                    btn.setAttribute("aria-pressed", "false");
                    btn.textContent = size;
                    btn.addEventListener("click", function () {
                        sizesEl.querySelectorAll(".size-button").forEach(function (other) {
                            other.classList.remove("selected");
                            other.setAttribute("aria-pressed", "false");
                        });
                        btn.classList.add("selected");
                        btn.setAttribute("aria-pressed", "true");
                        selectedSize = size;
                        setMessage("Selected size: " + size, null);
                    });
                    sizesEl.appendChild(btn);
                });
            }

            modal.hidden = false;
            requestAnimationFrame(function () {
                modal.classList.add("is-open");
            });
            if (backdrop) backdrop.classList.add("is-open");
            document.body.classList.add("menu-open");
            if (closeBtn) closeBtn.focus();
        }

        function close() {
            modal.classList.remove("is-open");
            if (backdrop) backdrop.classList.remove("is-open");
            document.body.classList.remove("menu-open");

            setTimeout(function () {
                modal.hidden = true;
            }, prefersReducedMotion() ? 0 : 280);

            if (lastTrigger) lastTrigger.focus();
        }

        if (closeBtn) closeBtn.addEventListener("click", close);
        if (backdrop) backdrop.addEventListener("click", close);

        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && !modal.hidden) close();
        });

        if (addBtn) {
            addBtn.addEventListener("click", function () {
                if (!currentProduct) return;
                if (!selectedSize) {
                    setMessage("Please select a size before adding to your bag.", "error");
                    return;
                }
                addItemToBag(currentProduct.id, selectedSize, 1);
                flashAddedButton(addBtn, "ADDED TO BAG ✓");
                setMessage("Added " + currentProduct.name + " (Size " + selectedSize + ") to your bag.", "success");
            });
        }

        document.addEventListener("click", function (event) {
            if (!(event.target instanceof Element)) return;
            var trigger = event.target.closest("[data-quick-id]");
            if (!trigger) return;

            var product = getProductById(trigger.getAttribute("data-quick-id"));
            if (!product) return;

            event.preventDefault();
            open(product, trigger);
        });
    }

    /* ----------------------------------------------------------
       HOMEPAGE: INTERACTIVE SHOP BY COLLECTION SHOWCASE
    ---------------------------------------------------------- */
    function initCollectionsShowcase() {
        var section = document.getElementById("collections");
        if (!section) return;

        var tabs = section.querySelectorAll("[data-collection-pick]");
        var previewImg = document.getElementById("collection-preview-img");
        var previewEyebrow = document.getElementById("collection-preview-eyebrow");
        var previewTitle = document.getElementById("collection-preview-title");
        var previewPrice = document.getElementById("collection-preview-price");
        var previewDesc = document.getElementById("collection-preview-desc");
        var previewLink = document.getElementById("collection-preview-link");
        var previewPdp = document.getElementById("collection-preview-pdp");
        var activeId = "core";

        function selectCollection(id) {
            if (activeId === id) return;
            var product = getProductById(id);
            if (!product) return;
            activeId = id;

            tabs.forEach(function (tab) {
                var isMatch = tab.getAttribute("data-collection-pick") === id;
                tab.classList.toggle("is-active", isMatch);
                tab.setAttribute("aria-selected", isMatch ? "true" : "false");
            });

            if (previewImg) {
                if (prefersReducedMotion()) {
                    previewImg.src = product.image;
                    previewImg.alt = product.imageAlt;
                } else {
                    previewImg.classList.add("is-switching");
                    setTimeout(function () {
                        previewImg.src = product.image;
                        previewImg.alt = product.imageAlt;
                        previewImg.classList.remove("is-switching");
                    }, 110);
                }
            }

            if (previewEyebrow) previewEyebrow.textContent = product.index + " · " + product.categoryLabel;
            if (previewTitle) previewTitle.textContent = product.name;
            if (previewPrice) previewPrice.textContent = formatPrice(product.price);
            if (previewDesc) previewDesc.textContent = product.description;

            if (previewLink) {
                var ctaLabel = product.category === "streetwear"
                    ? "SHOP OVERSIZED"
                    : product.category === "graphic"
                        ? "SHOP GRAPHIC"
                        : "SHOP ESSENTIALS";
                previewLink.href = "shop.html?category=" + encodeURIComponent(product.category);
                previewLink.innerHTML = ctaLabel + ' <span class="btn-arrow" aria-hidden="true">↗</span>';
            }
            if (previewPdp) {
                previewPdp.href = "product.html?id=" + encodeURIComponent(product.id);
            }
        }

        tabs.forEach(function (tab) {
            var id = tab.getAttribute("data-collection-pick");
            tab.addEventListener("click", function () {
                selectCollection(id);
            });
            tab.addEventListener("mouseenter", function () {
                selectCollection(id);
            });
            tab.addEventListener("focus", function () {
                selectCollection(id);
            });
        });
    }

    /* ----------------------------------------------------------
       CATALOGUE SEARCH OVERLAY (HISTORY, FUZZY MATCH, SORT & SUGGESTIONS)
    ---------------------------------------------------------- */
    function initSearchOverlay() {
        var triggers = document.querySelectorAll("[data-search-open]");
        if (!triggers.length) return;

        var SEARCH_HISTORY_KEY = "aestylia-search-history";

        function getSearchHistory() {
            try {
                var raw = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || "[]");
                return Array.isArray(raw) ? raw.slice(0, 5) : [];
            } catch (err) {
                return [];
            }
        }

        function addSearchHistory(term) {
            var clean = String(term || "").trim();
            if (clean.length < 2) return;
            var list = getSearchHistory().filter(function (t) {
                return t.toLowerCase() !== clean.toLowerCase();
            });
            list.unshift(clean);
            try {
                localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(list.slice(0, 5)));
            } catch (err) {
                // Ignore storage quota error
            }
            renderSearchHistory();
        }

        function clearSearchHistory() {
            try {
                localStorage.removeItem(SEARCH_HISTORY_KEY);
            } catch (err) {
                // Ignore
            }
            renderSearchHistory();
        }

        function levenshtein(a, b) {
            var alen = a.length;
            var blen = b.length;
            if (!alen) return blen;
            if (!blen) return alen;
            var prev = [];
            for (var j = 0; j <= blen; j++) prev[j] = j;
            for (var i = 1; i <= alen; i++) {
                var curr = [i];
                for (var k = 1; k <= blen; k++) {
                    var cost = a.charAt(i - 1) === b.charAt(k - 1) ? 0 : 1;
                    curr[k] = Math.min(curr[k - 1] + 1, prev[k] + 1, prev[k - 1] + cost);
                }
                prev = curr;
            }
            return prev[blen];
        }

        function matchesFuzzyQuery(rawQuery, haystack) {
            if (!rawQuery) return true;
            if (haystack.indexOf(rawQuery) !== -1) return true;
            var tokens = rawQuery.split(/\s+/).filter(Boolean);
            var words = haystack.split(/[^a-z0-9]+/).filter(Boolean);
            return tokens.every(function (token) {
                if (haystack.indexOf(token) !== -1) return true;
                if (token.length < 4) return false;
                var maxDist = token.length >= 6 ? 2 : 1;
                return words.some(function (word) {
                    return Math.abs(word.length - token.length) <= maxDist && levenshtein(token, word) <= maxDist;
                });
            });
        }

        var backdrop = document.createElement("div");
        backdrop.className = "search-backdrop";
        backdrop.id = "search-backdrop";

        var overlay = document.createElement("div");
        overlay.className = "search-overlay";
        overlay.id = "search-overlay";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.setAttribute("aria-label", "Search DROP 001 collection");
        overlay.hidden = true;

        overlay.innerHTML =
            '<div class="container">' +
            '  <div class="search-overlay-top">' +
            '    <p class="eyebrow">AESTYLIA / SEARCH DROP 001</p>' +
            '    <button type="button" class="search-close-btn" id="search-close-btn" aria-label="Close search">CLOSE ×</button>' +
            "  </div>" +
            '  <form class="search-form-bar" id="search-form" role="search">' +
            '    <input type="search" id="search-input" class="search-input" placeholder="Search AE Core Tee, Perspective, Oversized, Cream..." aria-label="Search collection" autocomplete="off">' +
            '    <button type="button" class="search-clear-btn" id="search-clear-btn" hidden>CLEAR</button>' +
            "  </form>" +
            '  <div class="search-quick-filters" aria-label="Quick collection queries">' +
            '    <button type="button" class="search-quick-btn" data-search-term="">All Drop 001</button>' +
            '    <button type="button" class="search-quick-btn" data-search-term="Essentials">Essentials</button>' +
            '    <button type="button" class="search-quick-btn" data-search-term="Graphic">Graphic</button>' +
            '    <button type="button" class="search-quick-btn" data-search-term="Oversized">Oversized</button>' +
            '    <button type="button" class="search-quick-btn" data-search-term="Lookbook">Lookbook</button>' +
            '    <button type="button" class="search-quick-btn" data-search-term="Journal">Journal</button>' +
            "  </div>" +
            '  <div class="search-history-row" id="search-history-row" hidden></div>' +
            '  <div class="search-meta-bar">' +
            '    <span class="search-result-count" id="search-result-count">03 RESULTS</span>' +
            '    <div class="sort-wrap">' +
            '      <label for="search-sort-select">SORT</label>' +
            '      <select id="search-sort-select" class="sort-select">' +
            '        <option value="relevance">Relevance</option>' +
            '        <option value="price-asc">Price: Low to High</option>' +
            '        <option value="price-desc">Price: High to Low</option>' +
            "      </select>" +
            "    </div>" +
            "  </div>" +
            '  <div class="search-results-grid" id="search-results" aria-live="polite"></div>' +
            "</div>";

        document.body.appendChild(backdrop);
        document.body.appendChild(overlay);

        var input = document.getElementById("search-input");
        var clearBtn = document.getElementById("search-clear-btn");
        var closeBtn = document.getElementById("search-close-btn");
        var resultsEl = document.getElementById("search-results");
        var resultCountEl = document.getElementById("search-result-count");
        var sortSelectEl = document.getElementById("search-sort-select");
        var historyRowEl = document.getElementById("search-history-row");
        var lastTrigger = null;

        function renderSearchHistory() {
            if (!historyRowEl) return;
            var history = getSearchHistory();
            if (!history.length) {
                historyRowEl.hidden = true;
                historyRowEl.innerHTML = "";
                return;
            }
            historyRowEl.hidden = false;
            historyRowEl.innerHTML =
                '<span class="search-history-label">RECENT</span>' +
                history.map(function (term) {
                    return '<button type="button" class="search-history-chip" data-history-term="' + escapeHTML(term) + '">' + escapeHTML(term) + "</button>";
                }).join("") +
                '<button type="button" class="search-history-clear" id="search-history-clear">CLEAR HISTORY</button>';
        }

        function renderResultCard(item) {
            return (
                '<a href="' + item.href + '" class="search-result-card">' +
                '  <img src="' + item.image + '" alt="' + escapeHTML(item.imageAlt) + '" width="76" height="98">' +
                "  <div>" +
                '    <p class="search-result-cat">' + escapeHTML(item.meta) + "</p>" +
                '    <p class="search-result-name">' + escapeHTML(item.title) + "</p>" +
                '    <p class="search-result-price">' + escapeHTML(item.sub) + "</p>" +
                "  </div>" +
                "</a>"
            );
        }

        function renderResults(rawQuery) {
            var q = (rawQuery || "").trim().toLowerCase();
            if (clearBtn) clearBtn.hidden = q.length === 0;

            var entries = [];

            products.forEach(function (p) {
                var haystack = [
                    p.name,
                    p.categoryLabel,
                    p.collectionLabel,
                    p.colorLabel,
                    p.description,
                    p.fitNote,
                    p.drop,
                    p.fitType
                ].join(" ").toLowerCase();
                if (!q || matchesFuzzyQuery(q, haystack)) {
                    entries.push({
                        href: "product.html?id=" + encodeURIComponent(p.id),
                        image: p.image,
                        imageAlt: p.imageAlt,
                        meta: p.index + " · " + p.categoryLabel,
                        title: p.name,
                        sub: formatPrice(p.price),
                        priceVal: Number(p.price) || 0,
                        isProduct: true
                    });
                }
            });

            if (q) {
                (window.AESTYLIA_CONCEPT_PIECES || []).forEach(function (c) {
                    var hay = [c.name, c.index, c.status, c.colorLabel, c.description, "drops", "hoodie", "concept"].join(" ").toLowerCase();
                    if (matchesFuzzyQuery(q, hay)) {
                        entries.push({
                            href: "drops.html",
                            image: c.image,
                            imageAlt: c.imageAlt,
                            meta: "DROPS · " + c.index,
                            title: c.name,
                            sub: "CONCEPT ONLY",
                            priceVal: 999999
                        });
                    }
                });

                (window.AESTYLIA_LOOKBOOK_SPREADS || []).forEach(function (sp) {
                    var hay = [sp.title, sp.subtitle, sp.caption, sp.plateNumber, "lookbook"].join(" ").toLowerCase();
                    if (matchesFuzzyQuery(q, hay)) {
                        entries.push({
                            href: "lookbook.html#" + encodeURIComponent(sp.id),
                            image: sp.image,
                            imageAlt: sp.imageAlt,
                            meta: "LOOKBOOK · " + sp.plateNumber,
                            title: sp.title,
                            sub: "SHOP THE LOOK",
                            priceVal: 999999
                        });
                    }
                });

                (window.AESTYLIA_JOURNAL_ARTICLES || []).forEach(function (art) {
                    var hay = [art.title, art.category, art.categoryLabel, art.excerpt, "journal", "essay"].join(" ").toLowerCase();
                    if (matchesFuzzyQuery(q, hay)) {
                        entries.push({
                            href: "journal.html?article=" + encodeURIComponent(art.slug),
                            image: art.coverImage,
                            imageAlt: art.coverAlt,
                            meta: "JOURNAL · " + art.category,
                            title: art.title,
                            sub: art.readTime,
                            priceVal: 999999
                        });
                    }
                });
            }

            var sortMode = sortSelectEl ? sortSelectEl.value : "relevance";
            if (sortMode === "price-asc") {
                entries.sort(function (a, b) { return a.priceVal - b.priceVal; });
            } else if (sortMode === "price-desc") {
                entries.sort(function (a, b) {
                    if (a.isProduct && !b.isProduct) return -1;
                    if (!a.isProduct && b.isProduct) return 1;
                    return b.priceVal - a.priceVal;
                });
            }

            if (resultCountEl) {
                resultCountEl.textContent = String(entries.length).padStart(2, "0") + (entries.length === 1 ? " RESULT" : " RESULTS");
            }

            if (!resultsEl) return;
            if (entries.length === 0) {
                var fallbackCards = products.map(function (p) {
                    return renderResultCard({
                        href: "product.html?id=" + encodeURIComponent(p.id),
                        image: p.image,
                        imageAlt: p.imageAlt,
                        meta: p.index + " · " + p.categoryLabel,
                        title: p.name,
                        sub: formatPrice(p.price)
                    });
                }).join("");

                resultsEl.innerHTML =
                    '<div class="search-fallback-wrap">' +
                    '  <p class="search-empty">No pieces or editorial notes match "' + escapeHTML(q) + '". Try Essentials, Graphic, Oversized, Lookbook, or Journal.</p>' +
                    '  <p class="search-fallback-heading">EXPLORE DROP 001 INSTEAD</p>' +
                    "</div>" +
                    fallbackCards;
                return;
            }

            resultsEl.innerHTML = entries.slice(0, 9).map(renderResultCard).join("");
        }

        function openSearch(trigger) {
            lastTrigger = trigger || null;
            var drawer = document.getElementById("mobile-drawer");
            var drawerBackdrop = document.getElementById("drawer-backdrop");
            var navToggle = document.getElementById("nav-toggle");
            if (drawer && drawer.classList.contains("is-open")) {
                drawer.classList.remove("is-open");
                if (drawerBackdrop) drawerBackdrop.classList.remove("is-open");
                drawer.setAttribute("aria-hidden", "true");
                if (navToggle) navToggle.setAttribute("aria-expanded", "false");
            }

            overlay.hidden = false;
            backdrop.classList.add("is-open");
            requestAnimationFrame(function () {
                overlay.classList.add("is-open");
            });
            document.body.classList.add("menu-open");
            triggers.forEach(function (t) { t.setAttribute("aria-expanded", "true"); });

            renderSearchHistory();
            renderResults(input ? input.value : "");
            if (input) {
                setTimeout(function () { input.focus(); }, 60);
            }
        }

        function closeSearch() {
            overlay.classList.remove("is-open");
            backdrop.classList.remove("is-open");
            document.body.classList.remove("menu-open");
            triggers.forEach(function (t) { t.setAttribute("aria-expanded", "false"); });

            setTimeout(function () {
                overlay.hidden = true;
            }, prefersReducedMotion() ? 0 : 280);

            if (lastTrigger) lastTrigger.focus();
        }

        triggers.forEach(function (trigger) {
            trigger.addEventListener("click", function () {
                if (!overlay.hidden) {
                    closeSearch();
                } else {
                    openSearch(trigger);
                }
            });
        });

        if (closeBtn) closeBtn.addEventListener("click", closeSearch);
        backdrop.addEventListener("click", closeSearch);

        if (input) {
            input.addEventListener("input", function () {
                renderResults(input.value);
            });
        }

        if (sortSelectEl) {
            sortSelectEl.addEventListener("change", function () {
                renderResults(input ? input.value : "");
            });
        }

        if (clearBtn && input) {
            clearBtn.addEventListener("click", function () {
                input.value = "";
                renderResults("");
                input.focus();
            });
        }

        if (historyRowEl) {
            historyRowEl.addEventListener("click", function (event) {
                if (!(event.target instanceof Element)) return;
                if (event.target.closest("#search-history-clear")) {
                    clearSearchHistory();
                    return;
                }
                var chip = event.target.closest("[data-history-term]");
                if (!chip) return;
                var term = chip.getAttribute("data-history-term") || "";
                if (input) {
                    input.value = term;
                    input.focus();
                }
                renderResults(term);
            });
        }

        if (resultsEl) {
            resultsEl.addEventListener("click", function (event) {
                if (!(event.target instanceof Element)) return;
                if (event.target.closest(".search-result-card") && input && input.value.trim()) {
                    addSearchHistory(input.value.trim());
                }
            });
        }

        overlay.querySelectorAll("[data-search-term]").forEach(function (btn) {
            btn.addEventListener("click", function () {
                var term = btn.getAttribute("data-search-term") || "";
                if (input) {
                    input.value = term;
                    input.focus();
                }
                if (term) addSearchHistory(term);
                renderResults(term);
            });
        });

        var form = document.getElementById("search-form");
        if (form) {
            form.addEventListener("submit", function (event) {
                event.preventDefault();
                if (input && input.value.trim()) {
                    addSearchHistory(input.value.trim());
                }
                var firstResult = resultsEl ? resultsEl.querySelector(".search-result-card") : null;
                if (firstResult) {
                    firstResult.click();
                }
            });
        }

        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && !overlay.hidden) {
                closeSearch();
                return;
            }
            if (
                event.key === "/" &&
                overlay.hidden &&
                event.target instanceof Element &&
                !/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)
            ) {
                event.preventDefault();
                openSearch(triggers[0]);
            }
        });
    }

    /* ----------------------------------------------------------
       DROPS ARCHIVE PAGE
    ---------------------------------------------------------- */
    function initDropsPage() {
        var dropsGrid = document.getElementById("drops-products-grid");
        var conceptGrid = document.getElementById("concept-archive-grid");

        if (dropsGrid) {
            dropsGrid.innerHTML = products.map(renderProductCardHTML).join("");
            refreshWishlistButtons();
        }

        if (conceptGrid) {
            var concepts = window.AESTYLIA_CONCEPT_PIECES || [];
            conceptGrid.innerHTML = concepts.map(function (piece) {
                return (
                    '<article class="concept-card">' +
                    '  <div class="concept-card-media">' +
                    '    <span class="product-card-flag">' + escapeHTML(piece.index) + "</span>" +
                    '    <img src="' + piece.image + '" alt="' + escapeHTML(piece.imageAlt) + '" width="900" height="1200" loading="lazy">' +
                    "  </div>" +
                    '  <div class="concept-card-copy">' +
                    '    <div class="editorial-tag-row">' +
                    '      <span class="editorial-tag editorial-tag--solid">' + escapeHTML(piece.status) + "</span>" +
                    "    </div>" +
                    "    <h3>" + escapeHTML(piece.name) + "</h3>" +
                    '    <p class="eyebrow" style="margin-bottom: 14px;">' + escapeHTML(piece.colorLabel) + "</p>" +
                    "    <p>" + escapeHTML(piece.description) + "</p>" +
                    '    <div class="drops-actions">' +
                    '      <a href="journal.html?article=study-heavyweight-fleece-concept" class="btn btn-outline-dark">READ CONCEPT NOTES <span class="btn-arrow" aria-hidden="true">↗</span></a>' +
                    '      <a href="shop.html" class="btn btn-primary">SHOP RELEASED DROP 001</a>' +
                    "    </div>" +
                    "  </div>" +
                    "</article>"
                );
            }).join("");
        }

        renderWaitlistSavedStatus();
    }

    function renderWaitlistSavedStatus() {
        var box = document.getElementById("waitlist-saved-status");
        if (!box) return;
        var list = [];
        try {
            list = JSON.parse(localStorage.getItem(WAITLIST_KEY) || "[]");
            if (!Array.isArray(list)) list = [];
        } catch (err) {
            list = [];
        }
        if (!list.length) {
            box.hidden = true;
            box.innerHTML = "";
            return;
        }
        box.hidden = false;
        box.innerHTML =
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">' +
            '  <span class="eyebrow">LOCAL PREVIEW WAITLIST ENTRIES (' + list.length + ")</span>" +
            '  <button type="button" class="acct-inline-link" id="waitlist-clear-all">WITHDRAW ALL</button>' +
            "</div>" +
            '<div class="waitlist-saved-pills">' +
            list.map(function (email) {
                return (
                    '<span class="waitlist-saved-chip">' +
                    escapeHTML(email) +
                    ' <button type="button" data-waitlist-remove="' + escapeHTML(email) + '" aria-label="Withdraw ' + escapeHTML(email) + ' from waitlist">×</button>' +
                    "</span>"
                );
            }).join("") +
            "</div>";

        var clearBtn = document.getElementById("waitlist-clear-all");
        if (clearBtn) {
            clearBtn.addEventListener("click", function () {
                try {
                    localStorage.removeItem(WAITLIST_KEY);
                } catch (err) {
                    // Ignore storage error
                }
                renderWaitlistSavedStatus();
                showToast("WAITLIST CLEARED", "Local preview entries removed.");
            });
        }
        box.querySelectorAll("[data-waitlist-remove]").forEach(function (btn) {
            btn.addEventListener("click", function () {
                var targetEmail = btn.getAttribute("data-waitlist-remove");
                var next = list.filter(function (e) { return e !== targetEmail; });
                try {
                    localStorage.setItem(WAITLIST_KEY, JSON.stringify(next));
                } catch (err) {
                    // Ignore storage error
                }
                renderWaitlistSavedStatus();
                showToast("WAITLIST UPDATED", "Removed " + targetEmail);
            });
        });
    }

    /* ----------------------------------------------------------
       LOOKBOOK PAGE, PLATE FILTERS, SHARE LINK & SHOP THE LOOK DRAWER
    ---------------------------------------------------------- */
    function initLookbookPage() {
        var feed = document.getElementById("lookbook-spreads");
        if (!feed) return;

        var spreads = window.AESTYLIA_LOOKBOOK_SPREADS || [];
        var filterBtns = document.querySelectorAll("[data-lookbook-filter]");
        var countEl = document.getElementById("lookbook-count");
        var activeLookFilter = "all";

        function matchesLookFilter(sp) {
            if (activeLookFilter === "all") return true;
            if (activeLookFilter === "detail") return sp.id === "spread-05" || /detail|construction/i.test(sp.subtitle || "");
            var fids = Array.isArray(sp.featuredIds) ? sp.featuredIds : [];
            if (activeLookFilter === "essentials") return fids.indexOf("core") !== -1;
            if (activeLookFilter === "graphic") return fids.indexOf("graphic") !== -1;
            if (activeLookFilter === "streetwear") return fids.indexOf("oversized") !== -1;
            return true;
        }

        function renderLookbookSpreads() {
            var visible = spreads.filter(matchesLookFilter);
            if (countEl) {
                countEl.textContent = "SHOWING " + String(visible.length).padStart(2, "0") + (visible.length === 1 ? " PLATE" : " PLATES");
            }
            feed.innerHTML = visible.map(function (sp) {
                var layoutClass = "lookbook-layout--" + (sp.layout || "portrait");
                return (
                    '<article class="lookbook-plate reveal is-visible ' + layoutClass + '" id="' + escapeHTML(sp.id) + '">' +
                    '  <div class="lookbook-plate-media">' +
                    '    <img src="' + sp.image + '" alt="' + escapeHTML(sp.imageAlt) + '" loading="lazy">' +
                    "  </div>" +
                    '  <div class="lookbook-plate-foot">' +
                    "    <div>" +
                    '      <p class="eyebrow">' + escapeHTML(sp.plateNumber + " · " + sp.subtitle) + "</p>" +
                    "      <h2>" + escapeHTML(sp.title) + "</h2>" +
                    '      <p class="lookbook-plate-caption">' + escapeHTML(sp.caption) + "</p>" +
                    "    </div>" +
                    '    <div class="lookbook-plate-actions">' +
                    '      <button type="button" class="btn btn-primary" data-look-open="' + escapeHTML(sp.id) + '">SHOP THE LOOK <span class="btn-arrow" aria-hidden="true">↗</span></button>' +
                    '      <button type="button" class="btn btn-outline-dark acct-btn-sm" data-look-share="' + escapeHTML(sp.id) + '">COPY LINK</button>' +
                    "    </div>" +
                    "  </div>" +
                    "</article>"
                );
            }).join("");
        }

        filterBtns.forEach(function (btn) {
            btn.addEventListener("click", function () {
                activeLookFilter = btn.getAttribute("data-lookbook-filter") || "all";
                filterBtns.forEach(function (b) {
                    var active = b === btn;
                    b.classList.toggle("is-active", active);
                    b.setAttribute("aria-pressed", active ? "true" : "false");
                });
                renderLookbookSpreads();
            });
        });

        renderLookbookSpreads();

        var drawer = document.getElementById("look-drawer");
        var backdrop = document.getElementById("look-drawer-backdrop");
        var closeBtn = document.getElementById("look-drawer-close");
        var eyebrowEl = document.getElementById("look-drawer-eyebrow");
        var titleEl = document.getElementById("look-drawer-title");
        var captionEl = document.getElementById("look-drawer-caption");
        var itemsEl = document.getElementById("look-drawer-items");
        var lastTrigger = null;

        function getSpreadById(id) {
            for (var i = 0; i < spreads.length; i++) {
                if (spreads[i].id === id) return spreads[i];
            }
            return null;
        }

        function openLookDrawer(spread, trigger) {
            if (!drawer || !spread) return;
            lastTrigger = trigger || null;
            if (eyebrowEl) eyebrowEl.textContent = spread.plateNumber + " · SHOP THE LOOK";
            if (titleEl) titleEl.textContent = spread.title;
            if (captionEl) captionEl.textContent = spread.caption;

            var pieces = (spread.featuredIds || []).map(getProductById).filter(Boolean);
            if (itemsEl) {
                itemsEl.innerHTML = pieces.map(function (piece) {
                    var sizeOpts = (piece.sizes || ["S", "M", "L", "XL"]).map(function (s) {
                        return '<option value="' + s + '">Size ' + s + "</option>";
                    }).join("");
                    var saved = isWishlisted(piece.id);
                    return (
                        '<article class="look-drawer-item">' +
                        '  <a href="product.html?id=' + encodeURIComponent(piece.id) + '" class="look-drawer-item-media">' +
                        '    <img src="' + piece.image + '" alt="' + escapeHTML(piece.imageAlt) + '">' +
                        "  </a>" +
                        '  <div class="look-drawer-item-body">' +
                        '    <p class="eyebrow">' + escapeHTML(piece.categoryLabel) + "</p>" +
                        '    <h3><a href="product.html?id=' + encodeURIComponent(piece.id) + '">' + escapeHTML(piece.name) + "</a></h3>" +
                        '    <p class="tabular" style="font-size:14px; font-weight:600;">' + formatPrice(piece.price) + "</p>" +
                        '    <div class="look-drawer-item-controls">' +
                        '      <label class="sr-only" for="look-size-' + piece.id + '">Select size for ' + escapeHTML(piece.name) + "</label>" +
                        '      <select id="look-size-' + piece.id + '" class="sort-select" data-look-size="' + piece.id + '">' + sizeOpts + "</select>" +
                        '      <button type="button" class="btn btn-primary acct-btn-sm" data-look-add="' + piece.id + '">ADD TO BAG</button>' +
                        '      <button type="button" class="btn btn-outline-dark acct-btn-sm' + (saved ? " is-saved" : "") + '" data-wishlist-id="' + piece.id + '" aria-pressed="' + (saved ? "true" : "false") + '">' +
                        '        <span class="wishlist-btn-label">' + (saved ? "SAVED IN WISHLIST" : "SAVE TO WISHLIST") + "</span>" +
                        "      </button>" +
                        "    </div>" +
                        "  </div>" +
                        "</article>"
                    );
                }).join("");
                refreshWishlistButtons();
            }

            drawer.hidden = false;
            if (backdrop) backdrop.classList.add("is-open");
            requestAnimationFrame(function () {
                drawer.classList.add("is-open");
            });
            document.body.classList.add("menu-open");
            if (closeBtn) closeBtn.focus();
        }

        function closeLookDrawer() {
            if (!drawer || drawer.hidden) return;
            drawer.classList.remove("is-open");
            if (backdrop) backdrop.classList.remove("is-open");
            document.body.classList.remove("menu-open");
            setTimeout(function () {
                drawer.hidden = true;
            }, prefersReducedMotion() ? 0 : 280);
            if (lastTrigger && typeof lastTrigger.focus === "function") lastTrigger.focus();
        }

        feed.addEventListener("click", function (event) {
            if (!(event.target instanceof Element)) return;
            var shareBtn = event.target.closest("[data-look-share]");
            if (shareBtn) {
                var plateId = shareBtn.getAttribute("data-look-share");
                var shareUrl = window.location.origin + window.location.pathname + "#" + encodeURIComponent(plateId || "");
                if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                    navigator.clipboard.writeText(shareUrl).then(function () {
                        showToast("PLATE LINK COPIED", "Ready to share.");
                    }).catch(function () {
                        showToast("PLATE ANCHOR READY", "#" + plateId);
                    });
                } else {
                    showToast("PLATE ANCHOR READY", "#" + plateId);
                }
                return;
            }

            var btn = event.target.closest("[data-look-open]");
            if (!btn) return;
            var spread = getSpreadById(btn.getAttribute("data-look-open"));
            if (spread) openLookDrawer(spread, btn);
        });

        if (itemsEl) {
            itemsEl.addEventListener("click", function (event) {
                if (!(event.target instanceof Element)) return;
                var addBtn = event.target.closest("[data-look-add]");
                if (!addBtn) return;
                var id = addBtn.getAttribute("data-look-add");
                var select = itemsEl.querySelector('[data-look-size="' + id + '"]');
                var size = select ? select.value : "M";
                if (addItemToBag(id, size, 1)) {
                    flashAddedButton(addBtn, "ADDED ✓");
                }
            });
        }

        if (closeBtn) closeBtn.addEventListener("click", closeLookDrawer);
        if (backdrop) backdrop.addEventListener("click", closeLookDrawer);
        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && drawer && !drawer.hidden) {
                closeLookDrawer();
            }
        });
    }

    /* ----------------------------------------------------------
       JOURNAL PAGE: SEARCH, CATEGORY FILTERS, READING PROGRESS & RELATED
    ---------------------------------------------------------- */
    function initJournalPage() {
        var grid = document.getElementById("journal-grid");
        var indexView = document.getElementById("journal-index-view");
        var readerView = document.getElementById("journal-reader-view");
        if (!grid || !indexView || !readerView) return;

        var articles = window.AESTYLIA_JOURNAL_ARTICLES || [];
        var catButtons = document.querySelectorAll("[data-journal-cat]");
        var searchInput = document.getElementById("journal-search-input");
        var countEl = document.getElementById("journal-count");
        var progressWrap = document.getElementById("journal-reader-progress");
        var progressBar = document.getElementById("journal-reader-progress-bar");
        var activeCat = "all";
        var searchTerm = "";

        function getArticleBySlug(slug) {
            for (var i = 0; i < articles.length; i++) {
                if (articles[i].slug === slug) return articles[i];
            }
            return null;
        }

        function updateReaderScrollProgress() {
            if (!progressWrap || !progressBar || readerView.hidden) {
                if (progressWrap) progressWrap.hidden = true;
                return;
            }
            progressWrap.hidden = false;
            var rect = readerView.getBoundingClientRect();
            var vh = window.innerHeight || document.documentElement.clientHeight;
            var scrollable = Math.max(1, readerView.offsetHeight - vh * 0.55);
            var passed = Math.max(0, -rect.top + 80);
            var ratio = Math.min(1, Math.max(0, passed / scrollable));
            progressBar.style.transform = "scaleX(" + ratio.toFixed(4) + ")";
        }

        window.addEventListener("scroll", updateReaderScrollProgress, { passive: true });

        function renderIndex() {
            var q = searchTerm.trim().toLowerCase();
            var list = articles.filter(function (a) {
                var catMatch = activeCat === "all" || a.category === activeCat;
                if (!catMatch) return false;
                if (!q) return true;
                var haystack = [
                    a.title,
                    a.excerpt,
                    a.categoryLabel,
                    a.author || "",
                    (a.paragraphs || []).join(" ")
                ].join(" ").toLowerCase();
                return haystack.indexOf(q) !== -1;
            });

            if (countEl) {
                countEl.textContent = "SHOWING " + String(list.length).padStart(2, "0") + (list.length === 1 ? " ESSAY" : " ESSAYS");
            }

            if (!list.length) {
                grid.innerHTML =
                    '<div class="shop-empty" style="grid-column:1 / -1;">' +
                    '  <p class="eyebrow">NO MATCHING ESSAYS</p>' +
                    "  <h3>NOTHING MATCHES YOUR SEARCH.</h3>" +
                    "  <p>Clear your keyword or topic filter to view all AESTYLIA editorial notes.</p>" +
                    '  <button type="button" class="btn btn-primary" id="journal-reset-search">SHOW ALL ESSAYS</button>' +
                    "</div>";
                var rst = document.getElementById("journal-reset-search");
                if (rst) {
                    rst.addEventListener("click", function () {
                        activeCat = "all";
                        searchTerm = "";
                        if (searchInput) searchInput.value = "";
                        catButtons.forEach(function (b) {
                            var isAll = b.getAttribute("data-journal-cat") === "all";
                            b.classList.toggle("is-active", isAll);
                            b.setAttribute("aria-pressed", isAll ? "true" : "false");
                        });
                        renderIndex();
                    });
                }
                return;
            }

            grid.innerHTML = list.map(function (art) {
                var byline = [art.author || "AESTYLIA Studio", art.publishedDate || ""].filter(Boolean).join(" · ");
                return (
                    '<article class="journal-card">' +
                    '  <a href="journal.html?article=' + encodeURIComponent(art.slug) + '" class="journal-card-media" data-journal-open="' + escapeHTML(art.slug) + '">' +
                    '    <img src="' + art.coverImage + '" alt="' + escapeHTML(art.coverAlt) + '" loading="lazy">' +
                    "  </a>" +
                    '  <div class="journal-card-body">' +
                    '    <div class="journal-card-meta">' +
                    "      <span>" + escapeHTML(art.index + " · " + art.categoryLabel) + "</span>" +
                    "      <span>" + escapeHTML(art.readTime) + "</span>" +
                    "    </div>" +
                    '    <h2><a href="journal.html?article=' + encodeURIComponent(art.slug) + '" data-journal-open="' + escapeHTML(art.slug) + '">' + escapeHTML(art.title) + "</a></h2>" +
                    '    <p class="eyebrow" style="margin-bottom:8px; opacity:0.78;">' + escapeHTML(byline) + "</p>" +
                    "    <p>" + escapeHTML(art.excerpt) + "</p>" +
                    '    <div class="journal-card-actions">' +
                    '      <a href="journal.html?article=' + encodeURIComponent(art.slug) + '" class="text-link" data-journal-open="' + escapeHTML(art.slug) + '">READ ESSAY <span aria-hidden="true">↗</span></a>' +
                    "    </div>" +
                    "  </div>" +
                    "</article>"
                );
            }).join("");
        }

        function showReader(article, pushHistory) {
            if (!article) {
                indexView.hidden = false;
                readerView.hidden = true;
                if (progressWrap) progressWrap.hidden = true;
                document.title = "Journal | AESTYLIA";
                renderIndex();
                return;
            }

            if (pushHistory && window.history && window.history.pushState) {
                window.history.pushState({ article: article.slug }, "", "journal.html?article=" + encodeURIComponent(article.slug));
            }

            var featured = getProductById(article.featuredProductId);
            var asideHTML = featured
                ? (
                    '<aside class="journal-reader-aside">' +
                    '  <p class="eyebrow">REFERENCED PIECE</p>' +
                    '  <img src="' + featured.image + '" alt="' + escapeHTML(featured.imageAlt) + '" style="margin:12px 0; aspect-ratio:3/4; object-fit:cover; width:100%;">' +
                    '  <h3 style="font-size:16px; font-weight:600;">' + escapeHTML(featured.name) + "</h3>" +
                    '  <p class="tabular" style="font-size:14px; font-weight:600; margin:6px 0 14px;">' + formatPrice(featured.price) + "</p>" +
                    '  <a href="product.html?id=' + encodeURIComponent(featured.id) + '" class="btn btn-primary" style="width:100%;">VIEW PIECE <span class="btn-arrow" aria-hidden="true">↗</span></a>' +
                    "</aside>"
                )
                : "";

            var paragraphsHTML = (article.paragraphs || []).map(function (p) {
                return "<p>" + escapeHTML(p) + "</p>";
            }).join("");

            var relatedArticles = articles.filter(function (a) {
                return a.slug !== article.slug;
            }).sort(function (a, b) {
                var aSame = a.category === article.category ? 0 : 1;
                var bSame = b.category === article.category ? 0 : 1;
                return aSame - bSame;
            }).slice(0, 2);

            var relatedHTML = relatedArticles.length
                ? (
                    '<section class="journal-related-section" id="journal-related-section" aria-label="Related essays">' +
                    '  <p class="eyebrow">CONTINUE READING</p>' +
                    '  <h3 style="font-size:clamp(22px, 2.5vw, 30px); margin-top:6px;">RELATED <em>ESSAYS</em></h3>' +
                    '  <div class="journal-related-grid">' +
                    relatedArticles.map(function (rel) {
                        return (
                            '<article class="journal-card">' +
                            '  <div class="journal-card-body">' +
                            '    <div class="journal-card-meta"><span>' + escapeHTML(rel.index + " · " + rel.categoryLabel) + "</span><span>" + escapeHTML(rel.readTime) + "</span></div>" +
                            '    <h4 style="font-size:18px; margin-bottom:8px;"><a href="journal.html?article=' + encodeURIComponent(rel.slug) + '" data-journal-open="' + escapeHTML(rel.slug) + '">' + escapeHTML(rel.title) + "</a></h4>" +
                            "    <p>" + escapeHTML(rel.excerpt) + "</p>" +
                            '    <div class="journal-card-actions"><a href="journal.html?article=' + encodeURIComponent(rel.slug) + '" class="text-link" data-journal-open="' + escapeHTML(rel.slug) + '">READ ESSAY ↗</a></div>' +
                            "  </div>" +
                            "</article>"
                        );
                    }).join("") +
                    "  </div>" +
                    "</section>"
                )
                : "";

            readerView.innerHTML =
                '<div class="journal-reader-back">' +
                '  <button type="button" class="text-link" id="journal-back-btn">← BACK TO ALL ESSAYS</button>' +
                "</div>" +
                '<div class="journal-reader-meta">' +
                "  <span>" + escapeHTML(article.index) + "</span>" +
                "  <span>·</span>" +
                "  <span>" + escapeHTML(article.categoryLabel) + "</span>" +
                "  <span>·</span>" +
                "  <span>" + escapeHTML(article.author || "AESTYLIA Studio Editorial") + "</span>" +
                "  <span>·</span>" +
                "  <span>" + escapeHTML(article.publishedDate || "2026") + "</span>" +
                "  <span>·</span>" +
                "  <span>" + escapeHTML(article.readTime) + "</span>" +
                "</div>" +
                "<h2>" + escapeHTML(article.title) + "</h2>" +
                '<div class="journal-share-row">' +
                '  <button type="button" class="btn btn-outline-dark acct-btn-sm" id="journal-copy-link">COPY ESSAY LINK</button>' +
                '  <button type="button" class="btn btn-outline-dark acct-btn-sm" id="journal-share-btn">SHARE ESSAY ↗</button>' +
                "</div>" +
                '<div class="journal-reader-hero">' +
                '  <img src="' + article.coverImage + '" alt="' + escapeHTML(article.coverAlt) + '">' +
                "</div>" +
                '<div class="journal-reader-layout">' +
                '  <div class="journal-reader-body">' + paragraphsHTML + "</div>" +
                asideHTML +
                "</div>" +
                relatedHTML;

            indexView.hidden = true;
            readerView.hidden = false;
            document.title = article.title + " | Journal | AESTYLIA";
            updateReaderScrollProgress();

            var backBtn = document.getElementById("journal-back-btn");
            if (backBtn) {
                backBtn.addEventListener("click", function () {
                    if (window.history && window.history.pushState) {
                        window.history.pushState({}, "", "journal.html");
                    }
                    showReader(null, false);
                });
            }

            var copyBtn = document.getElementById("journal-copy-link");
            if (copyBtn) {
                copyBtn.addEventListener("click", function () {
                    var url = window.location.href;
                    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                        navigator.clipboard.writeText(url).then(function () {
                            showToast("ESSAY LINK COPIED", article.title);
                        }).catch(function () {
                            showToast("LINK READY", article.title);
                        });
                    } else {
                        showToast("LINK READY", article.title);
                    }
                });
            }

            var shareBtn = document.getElementById("journal-share-btn");
            if (shareBtn) {
                shareBtn.addEventListener("click", function () {
                    var url = window.location.href;
                    if (navigator.share) {
                        navigator.share({
                            title: article.title + " | AESTYLIA Journal",
                            text: article.excerpt,
                            url: url
                        }).catch(function () {
                            // Cancelled
                        });
                    } else if (copyBtn) {
                        copyBtn.click();
                    }
                });
            }

            window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
        }

        catButtons.forEach(function (btn) {
            btn.addEventListener("click", function () {
                activeCat = btn.getAttribute("data-journal-cat") || "all";
                catButtons.forEach(function (b) {
                    var active = b === btn;
                    b.classList.toggle("is-active", active);
                    b.setAttribute("aria-pressed", active ? "true" : "false");
                });
                renderIndex();
            });
        });

        if (searchInput) {
            searchInput.addEventListener("input", function () {
                searchTerm = searchInput.value || "";
                renderIndex();
            });
        }

        document.addEventListener("click", function (event) {
            if (!(event.target instanceof Element)) return;
            var trigger = event.target.closest("#journal-page [data-journal-open]");
            if (!trigger) return;
            var slug = trigger.getAttribute("data-journal-open");
            var art = getArticleBySlug(slug);
            if (!art) return;
            event.preventDefault();
            showReader(art, true);
        });

        window.addEventListener("popstate", function () {
            var p = new URLSearchParams(window.location.search);
            var slug = p.get("article");
            showReader(slug ? getArticleBySlug(slug) : null, false);
        });

        var initialSlug = new URLSearchParams(window.location.search).get("article");
        if (initialSlug && getArticleBySlug(initialSlug)) {
            showReader(getArticleBySlug(initialSlug), false);
        } else {
            renderIndex();
        }
    }

    /* ----------------------------------------------------------
       FOOTER NEWSLETTER PREVIEW VALIDATION
    ---------------------------------------------------------- */
    function initNewsletterForms() {
        var forms = document.querySelectorAll("form[data-newsletter-form]");
        if (!forms.length) return;

        forms.forEach(function (form) {
            var emailInput = form.querySelector('input[type="email"]');
            var consentInput = form.querySelector('input[type="checkbox"]');
            var feedback = form.querySelector(".newsletter-feedback");

            function showFeedback(text, tone) {
                if (!feedback) return;
                feedback.hidden = false;
                feedback.className = "newsletter-feedback is-" + tone;
                feedback.textContent = text;
            }

            form.addEventListener("submit", function (event) {
                event.preventDefault();
                var emailVal = emailInput ? emailInput.value.trim() : "";
                var validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailVal) && emailVal.length <= 254;

                if (emailInput) emailInput.classList.toggle("is-invalid", !validEmail);

                if (!validEmail) {
                    showFeedback("Please enter a valid email address.", "error");
                    if (emailInput) emailInput.focus();
                    return;
                }

                if (consentInput && !consentInput.checked) {
                    showFeedback("Please confirm that you understand this preview form does not send live emails yet.", "error");
                    consentInput.focus();
                    return;
                }

                showFeedback(
                    "Preview verified for " + emailVal + ". Note: Email dispatch is not connected yet, so no mailing-list subscription was stored.",
                    "notice"
                );
                form.reset();
            });
        });
    }

    /* ----------------------------------------------------------
       GLOBAL SLIDE-OVER SHOPPING BAG & WISHLIST DRAWERS
    ---------------------------------------------------------- */
    function initSlideDrawers() {
        var isCartPage = window.location.pathname.indexOf("cart.html") !== -1;

        if (!document.getElementById("global-slide-backdrop")) {
            var bd = document.createElement("div");
            bd.id = "global-slide-backdrop";
            bd.className = "slide-drawer-backdrop";
            document.body.appendChild(bd);
        }

        if (!document.getElementById("bag-drawer")) {
            var bagDrawer = document.createElement("aside");
            bagDrawer.id = "bag-drawer";
            bagDrawer.className = "slide-drawer";
            bagDrawer.hidden = true;
            bagDrawer.setAttribute("role", "dialog");
            bagDrawer.setAttribute("aria-modal", "true");
            bagDrawer.setAttribute("aria-labelledby", "bag-drawer-title");
            bagDrawer.innerHTML =
                '<div class="slide-drawer-head">' +
                "  <div>" +
                '    <p class="eyebrow">DROP 001 SELECTION</p>' +
                '    <h2 id="bag-drawer-title">YOUR BAG</h2>' +
                "  </div>" +
                '  <button type="button" class="drawer-close" id="bag-drawer-close" aria-label="Close bag drawer">×</button>' +
                "</div>" +
                '<div class="slide-drawer-body" id="bag-drawer-items"></div>' +
                '<div class="slide-drawer-foot" id="bag-drawer-foot">' +
                '  <div class="promo-input-row">' +
                '    <label class="sr-only" for="drawer-promo-input">Promo code</label>' +
                '    <input type="text" id="drawer-promo-input" placeholder="PROMO CODE">' +
                '    <button type="button" class="btn btn-outline-dark acct-btn-sm" id="drawer-promo-apply">APPLY</button>' +
                "  </div>" +
                '  <p class="promo-feedback" id="drawer-promo-feedback" hidden></p>' +
                '  <div class="drawer-total-row">' +
                "    <span>ESTIMATED TOTAL</span>" +
                '    <span id="drawer-bag-total">₹0</span>' +
                "  </div>" +
                '  <a href="cart.html" class="btn btn-primary" style="width:100%;">VIEW BAG & CHECKOUT <span class="btn-arrow" aria-hidden="true">↗</span></a>' +
                "</div>";
            document.body.appendChild(bagDrawer);
        }

        if (!document.getElementById("wishlist-drawer")) {
            var wishDrawer = document.createElement("aside");
            wishDrawer.id = "wishlist-drawer";
            wishDrawer.className = "slide-drawer";
            wishDrawer.hidden = true;
            wishDrawer.setAttribute("role", "dialog");
            wishDrawer.setAttribute("aria-modal", "true");
            wishDrawer.setAttribute("aria-labelledby", "wishlist-drawer-title");
            wishDrawer.innerHTML =
                '<div class="slide-drawer-head">' +
                "  <div>" +
                '    <p class="eyebrow">CURATED SAVES</p>' +
                '    <h2 id="wishlist-drawer-title">WISHLIST</h2>' +
                "  </div>" +
                '  <button type="button" class="drawer-close" id="wishlist-drawer-close" aria-label="Close wishlist drawer">×</button>' +
                "</div>" +
                '<div class="slide-drawer-body" id="wishlist-drawer-items"></div>' +
                '<div class="slide-drawer-foot">' +
                '  <a href="shop.html" class="btn btn-outline-dark" style="width:100%;">EXPLORE DROP 001 <span class="btn-arrow" aria-hidden="true">↗</span></a>' +
                "</div>";
            document.body.appendChild(wishDrawer);
        }

        var backdrop = document.getElementById("global-slide-backdrop");
        var bagEl = document.getElementById("bag-drawer");
        var bagItemsEl = document.getElementById("bag-drawer-items");
        var bagFootEl = document.getElementById("bag-drawer-foot");
        var bagTotalEl = document.getElementById("drawer-bag-total");
        var bagClose = document.getElementById("bag-drawer-close");
        var drawerPromoInput = document.getElementById("drawer-promo-input");
        var drawerPromoApply = document.getElementById("drawer-promo-apply");
        var drawerPromoFeedback = document.getElementById("drawer-promo-feedback");

        var wishEl = document.getElementById("wishlist-drawer");
        var wishItemsEl = document.getElementById("wishlist-drawer-items");
        var wishClose = document.getElementById("wishlist-drawer-close");
        var lastTrigger = null;

        function renderBagDrawer() {
            if (!bagItemsEl) return;
            var bag = getBag();
            var totals = evaluateBagTotals(bag);
            if (!bag.length) {
                bagItemsEl.innerHTML =
                    '<div class="slide-drawer-empty">' +
                    '  <p class="eyebrow">EMPTY BAG</p>' +
                    "  <p>No garments selected yet. Explore Drop 001 essentials.</p>" +
                    '  <a href="shop.html" class="btn btn-primary acct-btn-sm">SHOP DROP 001 ↗</a>' +
                    "</div>";
                if (bagFootEl) bagFootEl.hidden = true;
                return;
            }
            if (bagFootEl) bagFootEl.hidden = false;
            if (bagTotalEl) bagTotalEl.textContent = formatPrice(totals.total);
            if (drawerPromoInput && getActivePromoCode() && !drawerPromoInput.value) {
                drawerPromoInput.value = getActivePromoCode();
            }

            bagItemsEl.innerHTML = bag.map(function (item, idx) {
                var p = getProductById(item.id);
                var img = p ? p.image : "assets/images/product-core.webp";
                return (
                    '<article class="drawer-item-card">' +
                    '  <img src="' + img + '" alt="' + escapeHTML(item.name) + '">' +
                    '  <div class="drawer-item-info">' +
                    '    <div class="drawer-item-top">' +
                    '      <a href="product.html?id=' + encodeURIComponent(item.id) + '">' + escapeHTML(item.name) + "</a>" +
                    '      <span class="drawer-item-price">' + formatPrice(item.price * item.quantity) + "</span>" +
                    "    </div>" +
                    '    <p class="drawer-item-sub">SIZE ' + escapeHTML(item.size) + "</p>" +
                    '    <div class="drawer-item-controls">' +
                    '      <div class="drawer-qty-stepper">' +
                    '        <button type="button" data-drawer-qty="dec" data-idx="' + idx + '" aria-label="Decrease quantity">−</button>' +
                    "        <span>" + item.quantity + "</span>" +
                    '        <button type="button" data-drawer-qty="inc" data-idx="' + idx + '" aria-label="Increase quantity">+</button>' +
                    "      </div>" +
                    '      <button type="button" class="drawer-remove-link" data-drawer-remove="' + idx + '">REMOVE</button>' +
                    "    </div>" +
                    "  </div>" +
                    "</article>"
                );
            }).join("");
        }

        function renderWishlistDrawer() {
            if (!wishItemsEl) return;
            var ids = getGuestWishlist();
            var items = ids.map(getProductById).filter(Boolean);
            if (!items.length) {
                wishItemsEl.innerHTML =
                    '<div class="slide-drawer-empty">' +
                    '  <p class="eyebrow">EMPTY WISHLIST</p>' +
                    "  <p>Save silhouettes you want to revisit across Drop 001.</p>" +
                    '  <a href="shop.html" class="btn btn-primary acct-btn-sm">BROWSE PIECES ↗</a>' +
                    "</div>";
                return;
            }
            wishItemsEl.innerHTML = items.map(function (p) {
                return (
                    '<article class="drawer-item-card">' +
                    '  <img src="' + p.image + '" alt="' + escapeHTML(p.imageAlt) + '">' +
                    '  <div class="drawer-item-info">' +
                    '    <div class="drawer-item-top">' +
                    '      <a href="product.html?id=' + encodeURIComponent(p.id) + '">' + escapeHTML(p.name) + "</a>" +
                    '      <span class="drawer-item-price">' + formatPrice(p.price) + "</span>" +
                    "    </div>" +
                    '    <p class="drawer-item-sub">' + escapeHTML(p.colorLabel) + "</p>" +
                    '    <div class="drawer-item-controls">' +
                    '      <select class="sort-select" style="min-height:32px; padding:4px 8px; font-size:11px;" data-wish-size="' + p.id + '" aria-label="Size for ' + escapeHTML(p.name) + '">' +
                    '        <option value="S">S</option><option value="M" selected>M</option><option value="L">L</option><option value="XL">XL</option>' +
                    "      </select>" +
                    '      <button type="button" class="btn btn-primary acct-btn-sm" data-wish-move="' + p.id + '">MOVE TO BAG</button>' +
                    '      <button type="button" class="drawer-remove-link" data-wish-del="' + p.id + '">REMOVE</button>' +
                    "    </div>" +
                    "  </div>" +
                    "</article>"
                );
            }).join("");
        }

        function closeAllSlideDrawers() {
            if (backdrop) backdrop.classList.remove("is-open");
            [bagEl, wishEl].forEach(function (d) {
                if (!d || d.hidden) return;
                d.classList.remove("is-open");
                setTimeout(function () { d.hidden = true; }, prefersReducedMotion() ? 0 : 300);
            });
            document.body.classList.remove("menu-open");
            if (lastTrigger && typeof lastTrigger.focus === "function") lastTrigger.focus();
        }

        function openSlideDrawer(targetDrawer, trigger) {
            closeAllSlideDrawers();
            lastTrigger = trigger || null;
            if (!targetDrawer) return;
            renderBagDrawer();
            renderWishlistDrawer();
            targetDrawer.hidden = false;
            if (backdrop) backdrop.classList.add("is-open");
            requestAnimationFrame(function () {
                targetDrawer.classList.add("is-open");
            });
            document.body.classList.add("menu-open");
            var closeButton = targetDrawer.querySelector(".drawer-close");
            if (closeButton) closeButton.focus();
        }

        if (bagItemsEl) {
            bagItemsEl.addEventListener("click", function (event) {
                if (!(event.target instanceof Element)) return;
                var qBtn = event.target.closest("[data-drawer-qty]");
                if (qBtn) {
                    var idx = Number(qBtn.getAttribute("data-idx"));
                    var dir = qBtn.getAttribute("data-drawer-qty");
                    var bag = getBag();
                    if (!bag[idx]) return;
                    if (dir === "inc") bag[idx].quantity += 1;
                    else if (dir === "dec" && bag[idx].quantity > 1) bag[idx].quantity -= 1;
                    saveBag(bag);
                    renderBagDrawer();
                    return;
                }
                var remBtn = event.target.closest("[data-drawer-remove]");
                if (remBtn) {
                    var rIdx = Number(remBtn.getAttribute("data-drawer-remove"));
                    var cur = getBag();
                    cur.splice(rIdx, 1);
                    saveBag(cur);
                    renderBagDrawer();
                }
            });
        }

        if (wishItemsEl) {
            wishItemsEl.addEventListener("click", function (event) {
                if (!(event.target instanceof Element)) return;
                var moveBtn = event.target.closest("[data-wish-move]");
                if (moveBtn) {
                    var id = moveBtn.getAttribute("data-wish-move");
                    var sel = wishItemsEl.querySelector('[data-wish-size="' + id + '"]');
                    var size = sel ? sel.value : "M";
                    if (addItemToBag(id, size, 1)) {
                        openSlideDrawer(bagEl, moveBtn);
                    }
                    return;
                }
                var delBtn = event.target.closest("[data-wish-del]");
                if (delBtn) {
                    var dId = delBtn.getAttribute("data-wish-del");
                    toggleWishlistItem(dId);
                    renderWishlistDrawer();
                }
            });
        }

        if (drawerPromoApply && drawerPromoInput) {
            drawerPromoApply.addEventListener("click", function () {
                var code = drawerPromoInput.value.trim().toUpperCase();
                var res = evaluateBagTotals(getBag(), code);
                if (drawerPromoFeedback) {
                    drawerPromoFeedback.hidden = false;
                    drawerPromoFeedback.className = "promo-feedback" + (res.promo.valid ? "" : " is-error");
                    drawerPromoFeedback.textContent = res.promo.message;
                }
                setActivePromoCode(res.promo.valid ? res.promo.code : "");
                renderBagDrawer();
            });
        }

        document.addEventListener("click", function (event) {
            if (!(event.target instanceof Element)) return;
            var wishOpen = event.target.closest("[data-wishlist-open]");
            if (wishOpen) {
                event.preventDefault();
                openSlideDrawer(wishEl, wishOpen);
                return;
            }
            var bagTrigger = event.target.closest(".bag-link");
            if (bagTrigger && !isCartPage && !event.metaKey && !event.ctrlKey) {
                event.preventDefault();
                openSlideDrawer(bagEl, bagTrigger);
            }
        });

        if (bagClose) bagClose.addEventListener("click", closeAllSlideDrawers);
        if (wishClose) wishClose.addEventListener("click", closeAllSlideDrawers);
        if (backdrop) backdrop.addEventListener("click", closeAllSlideDrawers);
        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape") {
                if ((bagEl && !bagEl.hidden) || (wishEl && !wishEl.hidden)) {
                    closeAllSlideDrawers();
                }
            }
        });

        window._aestyliaRenderBagDrawer = renderBagDrawer;
        window._aestyliaRenderWishlistDrawer = renderWishlistDrawer;
        window._aestyliaOpenBagDrawer = function (trigger) {
            if (!isCartPage) openSlideDrawer(bagEl, trigger);
        };
    }

    /* ----------------------------------------------------------
       HOMEPAGE INTERACTIVE LOOKBOOK HOTSPOTS ("SHOP THE FRAME")
    ---------------------------------------------------------- */
    function initLookbookHotspots() {
        var pins = document.querySelectorAll("[data-hotspot-product]");
        var popover = document.getElementById("campaign-hotspot-popover");
        if (!pins.length || !popover) return;

        var img = document.getElementById("hotspot-pop-img");
        var cat = document.getElementById("hotspot-pop-cat");
        var name = document.getElementById("hotspot-pop-name");
        var price = document.getElementById("hotspot-pop-price");
        var addBtn = document.getElementById("hotspot-pop-add");
        var viewLink = document.getElementById("hotspot-pop-link");
        var activeProd = null;

        function selectPin(pin) {
            var pid = pin.getAttribute("data-hotspot-product");
            var prod = getProductById(pid);
            if (!prod) return;
            activeProd = prod;
            pins.forEach(function (p) {
                p.classList.toggle("is-active", p === pin);
                p.setAttribute("aria-pressed", p === pin ? "true" : "false");
            });
            if (img) {
                img.src = prod.image;
                img.alt = prod.imageAlt;
            }
            if (cat) cat.textContent = prod.drop + " · " + prod.categoryLabel;
            if (name) name.textContent = prod.name;
            if (price) price.textContent = formatPrice(prod.price);
            if (viewLink) viewLink.href = "product.html?id=" + encodeURIComponent(prod.id);
            popover.hidden = false;
        }

        pins.forEach(function (pin) {
            pin.addEventListener("click", function () {
                selectPin(pin);
            });
        });

        if (addBtn) {
            addBtn.addEventListener("click", function () {
                if (!activeProd) return;
                if (addItemToBag(activeProd.id, "M", 1)) {
                    flashAddedButton(addBtn, "ADDED ✓");
                    if (typeof window._aestyliaOpenBagDrawer === "function") {
                        window._aestyliaOpenBagDrawer(addBtn);
                    }
                }
            });
        }
    }

    /* ----------------------------------------------------------
       WAITLIST DROP SIGNUP (LOCAL PREVIEW STORAGE)
    ---------------------------------------------------------- */
    function initWaitlistForms() {
        var forms = document.querySelectorAll("form[data-waitlist-form]");
        if (!forms.length) return;
        forms.forEach(function (form) {
            var input = form.querySelector('input[type="email"]');
            var feedback = form.querySelector("[data-waitlist-feedback]");
            form.addEventListener("submit", function (event) {
                event.preventDefault();
                var val = input ? input.value.trim() : "";
                var valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val) && val.length <= 254;
                if (!valid) {
                    if (feedback) {
                        feedback.hidden = false;
                        feedback.className = "promo-feedback is-error";
                        feedback.textContent = "Please enter a valid email address to join the waitlist.";
                    }
                    return;
                }
                try {
                    var list = JSON.parse(localStorage.getItem(WAITLIST_KEY) || "[]");
                    if (!Array.isArray(list)) list = [];
                    if (list.indexOf(val) === -1) list.push(val);
                    localStorage.setItem(WAITLIST_KEY, JSON.stringify(list));
                } catch (err) {
                    // Ignore storage quota error
                }
                if (feedback) {
                    feedback.hidden = false;
                    feedback.className = "promo-feedback";
                    feedback.textContent = "Registered " + val + " in local preview waitlist. Release alerts activate once live email dispatch is connected.";
                }
                recordActivity("Waitlist joined", val + " added to local concept preview waitlist");
                renderWaitlistSavedStatus();
                form.reset();
            });
        });
    }

    /* ----------------------------------------------------------
       STYLE STUDIO & PERSONALIZED RECOMMENDATIONS ENGINE
    ---------------------------------------------------------- */
    function computeStyleMatch(answers) {
        var ans = answers || {};
        var scores = { core: 0, graphic: 0, oversized: 0 };

        if (ans.fit === "classic") scores.core += 3;
        if (ans.fit === "box") scores.graphic += 3;
        if (ans.fit === "oversized") scores.oversized += 3;

        if (ans.shade === "black") scores.core += 3;
        if (ans.shade === "cream") scores.graphic += 3;
        if (ans.shade === "charcoal") scores.oversized += 3;

        if (ans.mood === "minimal") scores.core += 2;
        if (ans.mood === "graphic") scores.graphic += 2;
        if (ans.mood === "street") scores.oversized += 2;

        var ranked = ["core", "graphic", "oversized"].map(function (id) {
            return { id: id, score: scores[id] };
        }).sort(function (a, b) {
            return b.score - a.score;
        });

        var primary = getProductById(ranked[0].id) || products[0];
        var secondary = getProductById(ranked[1].id) || products[1] || products[0];
        var size = ["S", "M", "L", "XL"].indexOf(ans.size) !== -1 ? ans.size : "M";

        var reasons = [];
        if (primary) {
            if (ans.fit === "oversized" || primary.id === "oversized") {
                reasons.push("Silhouette: " + primary.fitNote);
            } else {
                reasons.push("Proportion: " + primary.fitNote);
            }
            reasons.push("Shade Alignment: " + primary.colorLabel);
            reasons.push("Selected Preview Size: Size " + size + " (exact cm specs pending final production)");
        }

        var lookHash = primary && primary.id === "graphic" ? "lookbook.html#spread-02" : primary && primary.id === "oversized" ? "lookbook.html#spread-03" : "lookbook.html#spread-01";
        var essayHref = primary && primary.id === "oversized" ? "journal.html?article=minimal-vs-oversized-proportion" : "journal.html?article=monochrome-palette-layering";

        return {
            primary: primary,
            secondary: secondary,
            size: size,
            reasons: reasons,
            lookHref: lookHash,
            essayHref: essayHref,
            answers: {
                fit: ans.fit || "classic",
                shade: ans.shade || "black",
                mood: ans.mood || "minimal",
                size: size
            }
        };
    }

    function renderStyleRecommendations(excludeIds) {
        var section = document.getElementById("rec-personalized-section");
        var grid = document.getElementById("rec-personalized-grid");
        var subEl = document.getElementById("rec-personalized-sub");
        if (!section || !grid) return;

        var exclude = Array.isArray(excludeIds) ? excludeIds : [];
        var profile = getStyleProfile();
        var wishlist = getGuestWishlist();
        var ordered = [];
        var reasonMap = {};

        if (profile && profile.matchedId) {
            var matchedProd = getProductById(profile.matchedId);
            if (matchedProd && exclude.indexOf(matchedProd.id) === -1) {
                ordered.push(matchedProd);
                reasonMap[matchedProd.id] = "STYLE STUDIO MATCH · SIZE " + (profile.size || "M");
            }
            if (profile.secondaryId) {
                var secProd = getProductById(profile.secondaryId);
                if (secProd && exclude.indexOf(secProd.id) === -1 && ordered.indexOf(secProd) === -1) {
                    ordered.push(secProd);
                    reasonMap[secProd.id] = "COMPLEMENTARY PAIRING";
                }
            }
            if (subEl) subEl.textContent = "Curated around your local Style Studio preference.";
        } else if (wishlist.length) {
            wishlist.forEach(function (wid) {
                var wProd = getProductById(wid);
                if (wProd && exclude.indexOf(wProd.id) === -1) {
                    ordered.push(wProd);
                    reasonMap[wProd.id] = "FROM YOUR WISHLIST";
                }
            });
            if (subEl) subEl.textContent = "Paired from your saved Drop 001 wishlist selections.";
        }

        products.forEach(function (p) {
            if (exclude.indexOf(p.id) !== -1 || ordered.indexOf(p) !== -1) return;
            ordered.push(p);
            reasonMap[p.id] = p.id === "oversized"
                ? "DROP-SHOULDER VOLUME STUDY"
                : p.id === "graphic"
                    ? "ARCHITECTURAL STUDIO GRAPHIC"
                    : "MINIMAL MONOCHROME FOUNDATION";
        });

        var finalItems = ordered.slice(0, 3);
        if (!finalItems.length) {
            section.hidden = true;
            grid.innerHTML = "";
            return;
        }

        section.hidden = false;
        grid.innerHTML = finalItems.map(function (item, idx) {
            return (
                '<div class="rec-card-wrap">' +
                '  <p class="rec-reason-note">' + escapeHTML(reasonMap[item.id] || "DROP 001 SELECTION") + "</p>" +
                renderProductCardHTML(item, idx) +
                "</div>"
            );
        }).join("");
        refreshWishlistButtons();
    }

    function initStyleStudio() {
        var root = document.getElementById("style-studio-page");
        if (!root) return;

        var stepIndicator = document.getElementById("studio-step-indicator");
        var progressFill = document.getElementById("studio-progress-fill");
        var restartBtn = document.getElementById("studio-restart-btn");
        var clearSavedBtn = document.getElementById("studio-clear-saved");
        var quizStage = document.getElementById("studio-quiz-stage");
        var resultStage = document.getElementById("studio-result-stage");
        if (!quizStage || !resultStage) return;

        var questions = [
            {
                key: "fit",
                eyebrow: "01 · SILHOUETTE ARCHITECTURE",
                title: "HOW SHOULD YOUR TEE DRAPE?",
                lead: "Choose the shoulder line and everyday silhouette proportion you reach for most.",
                options: [
                    { value: "classic", kicker: "TAILORED CLASSIC", title: "Relaxed Classic Fit", desc: "Clean structured shoulder for crisp everyday minimalism." },
                    { value: "box", kicker: "CONTEMPORARY FRAME", title: "Contemporary Box Fit", desc: "Balanced boxy proportion built around chest graphic framing." },
                    { value: "oversized", kicker: "STREETWEAR VOLUME", title: "Drop-Shoulder Oversized", desc: "Generous streetwear drape with extended sleeves and relaxed volume." }
                ]
            },
            {
                key: "shade",
                eyebrow: "02 · MONOCHROME PALETTE",
                title: "WHICH SHADE ANCHORS YOUR ROTATION?",
                lead: "Drop 001 is calibrated across three foundational studio tones.",
                options: [
                    { value: "black", kicker: "CORE FOUNDATION", title: "Obsidian Black", desc: "Deep tonal black designed to disappear cleanly under any outer layer." },
                    { value: "cream", kicker: "WARM CONTRAST", title: "Studio Cream", desc: "Soft editorial off-white balancing sharp black typographic linework." },
                    { value: "charcoal", kicker: "MUTED STONE", title: "Washed Charcoal", desc: "Subtle weathered charcoal bridging deep black and concrete tones." }
                ]
            },
            {
                key: "mood",
                eyebrow: "03 · VISUAL EXPRESSION",
                title: "WHAT DEFINES YOUR DAILY STYLING?",
                lead: "Select the aesthetic direction that reflects how you wear Drop 001.",
                options: [
                    { value: "minimal", kicker: "QUIET ESSENTIAL", title: "Minimalist Uniform", desc: "Subtle chest mark, zero noise, effortless repeat wear." },
                    { value: "graphic", kicker: "EDITORIAL PERSPECTIVE", title: "Architectural Statement", desc: "Intentional graphic focal point worn solo or under open overshirts." },
                    { value: "street", kicker: "PROPORTION FIRST", title: "Statement Streetwear", desc: "Volume-driven layering paired with wide-leg trousers or cargos." }
                ]
            },
            {
                key: "size",
                eyebrow: "04 · PREVIEW SIZE",
                title: "WHICH SIZE DO YOU TYPICALLY CHOOSE?",
                lead: "We pre-select this preview size on your matched Drop 001 recommendation.",
                options: [
                    { value: "S", kicker: "SIZE 01", title: "Small (S)", desc: "Closer shoulder frame; clean length." },
                    { value: "M", kicker: "SIZE 02", title: "Medium (M)", desc: "Standard AESTYLIA studio proportion." },
                    { value: "L", kicker: "SIZE 03", title: "Large (L)", desc: "Relaxed room across chest and hem." },
                    { value: "XL", kicker: "SIZE 04", title: "Extra Large (XL)", desc: "Maximum width and expressive length." }
                ]
            }
        ];

        var savedProfile = getStyleProfile();
        var params = new URLSearchParams(window.location.search);
        var urlFit = params.get("fit");
        var urlShade = params.get("shade");
        var urlMood = params.get("mood");
        var urlSize = params.get("size");

        var answers = {
            fit: urlFit || (savedProfile && savedProfile.fit) || "classic",
            shade: urlShade || (savedProfile && savedProfile.shade) || "black",
            mood: urlMood || (savedProfile && savedProfile.mood) || "minimal",
            size: urlSize || (savedProfile && savedProfile.size) || "M"
        };
        var currentStep = 0;

        function renderResult(saveToStorage) {
            var match = computeStyleMatch(answers);
            if (!match.primary) return;

            if (saveToStorage) {
                try {
                    localStorage.setItem(STYLE_PROFILE_KEY, JSON.stringify({
                        fit: match.answers.fit,
                        shade: match.answers.shade,
                        mood: match.answers.mood,
                        size: match.answers.size,
                        matchedId: match.primary.id,
                        secondaryId: match.secondary ? match.secondary.id : "core"
                    }));
                } catch (err) {
                    // Ignore storage error
                }
                recordActivity("Style Studio match saved", match.primary.name + " (Size " + match.size + ")");
            }

            if (stepIndicator) stepIndicator.textContent = "STYLE MATCH READY";
            if (progressFill) progressFill.style.width = "100%";
            quizStage.hidden = true;
            resultStage.hidden = false;

            var secondaryHTML = match.secondary && match.secondary.id !== match.primary.id
                ? (
                    '<div class="studio-secondary-card">' +
                    "  <div>" +
                    '    <p class="eyebrow">COMPLEMENTARY ROTATION PIECE</p>' +
                    '    <h3 style="font-size:18px; margin-top:4px;">' + escapeHTML(match.secondary.name) + " — " + formatPrice(match.secondary.price) + "</h3>" +
                    '    <p style="font-size:13px; color:var(--charcoal); margin-top:4px;">' + escapeHTML(match.secondary.description) + "</p>" +
                    "  </div>" +
                    '  <a href="product.html?id=' + encodeURIComponent(match.secondary.id) + '" class="btn btn-outline-dark acct-btn-sm">VIEW PAIRING ↗</a>' +
                    "</div>"
                )
                : "";

            resultStage.innerHTML =
                '<div class="studio-result-grid">' +
                '  <div class="studio-result-media">' +
                '    <img src="' + match.primary.image + '" alt="' + escapeHTML(match.primary.imageAlt) + '">' +
                "  </div>" +
                "  <div>" +
                '    <p class="eyebrow">YOUR DROP 001 MATCH</p>' +
                '    <h2 style="font-size:clamp(28px, 3.6vw, 42px); margin-top:8px;">' + escapeHTML(match.primary.name) + "</h2>" +
                '    <p class="tabular" style="font-size:20px; font-weight:600; margin-top:6px;">' + formatPrice(match.primary.price) + "</p>" +
                '    <p style="font-size:15px; color:var(--charcoal); margin-top:12px;">' + escapeHTML(match.primary.description) + "</p>" +
                '    <div class="studio-result-reasons">' +
                match.reasons.map(function (r) { return "<p>• " + escapeHTML(r) + "</p>"; }).join("") +
                "    </div>" +
                '    <div class="studio-result-actions">' +
                '      <button type="button" class="btn btn-primary" id="studio-quick-add">ADD SIZE ' + escapeHTML(match.size) + " TO BAG</button>" +
                '      <a href="product.html?id=' + encodeURIComponent(match.primary.id) + '" class="btn btn-outline-dark">VIEW PIECE DETAILS ↗</a>' +
                '      <button type="button" class="btn btn-outline-dark acct-btn-sm" id="studio-copy-share">COPY SHARE URL</button>' +
                "    </div>" +
                '    <div style="display:flex; flex-wrap:wrap; gap:16px; margin-top:18px;">' +
                '      <a href="' + match.lookHref + '" class="text-link">SEE IN LOOKBOOK ↗</a>' +
                '      <a href="' + match.essayHref + '" class="text-link">READ STYLING ESSAY ↗</a>' +
                "    </div>" +
                "  </div>" +
                "</div>" +
                secondaryHTML;

            var quickAdd = document.getElementById("studio-quick-add");
            if (quickAdd) {
                quickAdd.addEventListener("click", function () {
                    if (addItemToBag(match.primary.id, match.size, 1)) {
                        flashAddedButton(quickAdd, "ADDED ✓");
                        if (typeof window._aestyliaOpenBagDrawer === "function") {
                            window._aestyliaOpenBagDrawer(quickAdd);
                        }
                    }
                });
            }

            var copyShare = document.getElementById("studio-copy-share");
            if (copyShare) {
                copyShare.addEventListener("click", function () {
                    var shareUrl = window.location.origin + window.location.pathname +
                        "?fit=" + encodeURIComponent(answers.fit) +
                        "&shade=" + encodeURIComponent(answers.shade) +
                        "&mood=" + encodeURIComponent(answers.mood) +
                        "&size=" + encodeURIComponent(answers.size);
                    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                        navigator.clipboard.writeText(shareUrl).then(function () {
                            showToast("STYLE RESULT COPIED", "Shareable Style Studio URL copied.");
                        }).catch(function () {
                            showToast("STYLE URL READY", match.primary.name);
                        });
                    } else {
                        showToast("STYLE URL READY", match.primary.name);
                    }
                });
            }
        }

        function renderStep() {
            var q = questions[currentStep];
            if (!q) return;
            quizStage.hidden = false;
            resultStage.hidden = true;

            var num = String(currentStep + 1).padStart(2, "0");
            if (stepIndicator) stepIndicator.textContent = "STEP " + num + " OF 0" + questions.length;
            if (progressFill) progressFill.style.width = (((currentStep + 1) / questions.length) * 100).toFixed(0) + "%";

            var selectedVal = answers[q.key];
            quizStage.innerHTML =
                '<div class="studio-question-wrap">' +
                '  <p class="eyebrow">' + escapeHTML(q.eyebrow) + "</p>" +
                "  <h2>" + escapeHTML(q.title) + "</h2>" +
                '  <p class="studio-question-lead">' + escapeHTML(q.lead) + "</p>" +
                '  <div class="studio-options-grid">' +
                q.options.map(function (opt) {
                    var activeCls = opt.value === selectedVal ? " is-selected" : "";
                    return (
                        '<button type="button" class="studio-option-card' + activeCls + '" data-studio-opt="' + escapeHTML(opt.value) + '" aria-pressed="' + (opt.value === selectedVal ? "true" : "false") + '">' +
                        '  <span class="studio-option-kicker">' + escapeHTML(opt.kicker) + "</span>" +
                        '  <span class="studio-option-title">' + escapeHTML(opt.title) + "</span>" +
                        '  <span class="studio-option-desc">' + escapeHTML(opt.desc) + "</span>" +
                        "</button>"
                    );
                }).join("") +
                "  </div>" +
                '  <div class="studio-quiz-nav">' +
                '    <button type="button" class="btn btn-outline-dark acct-btn-sm" id="studio-prev-btn"' + (currentStep === 0 ? " disabled" : "") + ">← PREVIOUS</button>" +
                '    <div style="display:flex; gap:10px; align-items:center;">' +
                '      <button type="button" class="acct-inline-link" id="studio-skip-btn">SKIP QUESTION</button>' +
                '      <button type="button" class="btn btn-primary" id="studio-next-btn">' + (currentStep === questions.length - 1 ? "REVEAL MY MATCH ↗" : "CONTINUE →") + "</button>" +
                "    </div>" +
                "  </div>" +
                "</div>";

            quizStage.querySelectorAll("[data-studio-opt]").forEach(function (btn) {
                btn.addEventListener("click", function () {
                    answers[q.key] = btn.getAttribute("data-studio-opt") || answers[q.key];
                    renderStep();
                });
            });

            var prevBtn = document.getElementById("studio-prev-btn");
            if (prevBtn) {
                prevBtn.addEventListener("click", function () {
                    if (currentStep > 0) {
                        currentStep -= 1;
                        renderStep();
                    }
                });
            }

            var skipBtn = document.getElementById("studio-skip-btn");
            if (skipBtn) {
                skipBtn.addEventListener("click", function () {
                    if (currentStep < questions.length - 1) {
                        currentStep += 1;
                        renderStep();
                    } else {
                        renderResult(true);
                    }
                });
            }

            var nextBtn = document.getElementById("studio-next-btn");
            if (nextBtn) {
                nextBtn.addEventListener("click", function () {
                    if (currentStep < questions.length - 1) {
                        currentStep += 1;
                        renderStep();
                    } else {
                        renderResult(true);
                    }
                });
            }
        }

        if (restartBtn) {
            restartBtn.addEventListener("click", function () {
                currentStep = 0;
                renderStep();
            });
        }

        if (clearSavedBtn) {
            clearSavedBtn.addEventListener("click", function () {
                try {
                    localStorage.removeItem(STYLE_PROFILE_KEY);
                } catch (err) {
                    // Ignore storage error
                }
                answers = { fit: "classic", shade: "black", mood: "minimal", size: "M" };
                currentStep = 0;
                renderStep();
                showToast("PREFERENCE CLEARED", "Local Style Studio match removed.");
            });
        }

        if (urlFit && urlShade && urlMood) {
            renderResult(false);
        } else {
            renderStep();
        }
    }

    /* ----------------------------------------------------------
       GLOBAL IMAGE ERROR FALLBACK, BREADCRUMB SCHEMA & FOOTER ACCORDION
    ---------------------------------------------------------- */
    function initImageFallbacks() {
        window.addEventListener("error", function (event) {
            var target = event.target;
            if (!target || target.tagName !== "IMG") return;
            if (target.dataset.fallbackApplied === "1") return;
            target.dataset.fallbackApplied = "1";
            target.classList.add("is-fallback-img");
            target.src = "assets/logos/aestylia-monogram.svg";
        }, true);
    }

    function initBreadcrumbSchema() {
        var nav = document.querySelector("nav.breadcrumb");
        if (!nav || document.getElementById("aestylia-breadcrumb-schema")) return;
        var items = [];
        var children = nav.querySelectorAll("a, span[aria-current]");
        children.forEach(function (node) {
            var name = (node.textContent || "").trim();
            if (!name || name === "/") return;
            var entry = {
                "@type": "ListItem",
                "position": items.length + 1,
                "name": name
            };
            if (node.tagName === "A" && node.href) {
                entry.item = node.href;
            }
            items.push(entry);
        });
        if (!items.length) return;
        var script = document.createElement("script");
        script.id = "aestylia-breadcrumb-schema";
        script.type = "application/ld+json";
        script.textContent = JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": items
        });
        document.head.appendChild(script);
    }

    function initFooterAccordion() {
        var cols = document.querySelectorAll(".site-footer .footer-col");
        if (!cols.length) return;
        cols.forEach(function (col, idx) {
            var heading = col.querySelector("h3");
            var list = col.querySelector("ul");
            if (!heading || !list || heading.querySelector(".footer-col-toggle")) return;
            var labelText = heading.textContent.trim();
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "footer-col-toggle";
            btn.setAttribute("aria-expanded", idx === 0 ? "true" : "false");
            btn.innerHTML = "<span>" + escapeHTML(labelText) + '</span><span aria-hidden="true">' + (idx === 0 ? "−" : "+") + "</span>";
            heading.classList.add("footer-heading-desktop");
            heading.insertAdjacentElement("beforebegin", btn);
            if (idx !== 0) col.classList.add("is-accordion-collapsed");
            btn.addEventListener("click", function () {
                var collapsed = col.classList.toggle("is-accordion-collapsed");
                btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
                var ind = btn.querySelector("span:last-child");
                if (ind) ind.textContent = collapsed ? "+" : "−";
            });
        });
    }

    function reorderSummaryToBag(itemsSummary, structuredItems) {
        var addedCount = 0;
        if (Array.isArray(structuredItems) && structuredItems.length) {
            structuredItems.forEach(function (entry) {
                if (entry && entry.id && entry.size && addItemToBag(entry.id, entry.size, entry.quantity || 1)) {
                    addedCount += 1;
                }
            });
        } else if (typeof itemsSummary === "string" && itemsSummary.trim()) {
            itemsSummary.split(",").forEach(function (segment) {
                var match = segment.trim().match(/^(.+?)\s*\(Size\s+([A-Z]+)\s*[×x]\s*(\d+)\)/i);
                if (!match) return;
                var nameLower = match[1].trim().toLowerCase();
                var size = match[2].toUpperCase();
                var qty = Math.max(1, parseInt(match[3], 10) || 1);
                var found = products.find(function (p) {
                    return p.name.toLowerCase() === nameLower;
                });
                if (found && addItemToBag(found.id, size, qty)) {
                    addedCount += 1;
                }
            });
        }
        if (addedCount > 0) {
            if (typeof window._aestyliaRenderCart === "function") {
                window._aestyliaRenderCart();
            }
            if (typeof window._aestyliaOpenBagDrawer === "function") {
                window._aestyliaOpenBagDrawer();
            }
            showToast("ADDED TO YOUR BAG", addedCount + (addedCount === 1 ? " line item restored." : " line items restored."));
        } else {
            showToast("UNABLE TO REORDER", "Matching Drop 001 pieces were not found.");
        }
        return addedCount;
    }

    /* ----------------------------------------------------------
       PUBLIC BRIDGE FOR ACCOUNT & SYNC ENGINE
    ---------------------------------------------------------- */
    window.AESTYLIA_APP = {
        getBag: getBag,
        saveBag: saveBag,
        addItemToBag: addItemToBag,
        reorderSummaryToBag: reorderSummaryToBag,
        getGuestWishlist: getGuestWishlist,
        saveGuestWishlist: saveGuestWishlist,
        refreshWishlistButtons: refreshWishlistButtons,
        renderProductCardHTML: renderProductCardHTML,
        escapeHTML: escapeHTML,
        showToast: showToast,
        formatPrice: formatPrice,
        recordActivity: recordActivity,
        getActivityLog: getActivityLog,
        dismissActivityItem: dismissActivityItem,
        clearActivityLog: clearActivityLog,
        getStyleProfile: getStyleProfile,
        computeStyleMatch: computeStyleMatch
    };

    /* ----------------------------------------------------------
       BOOT
    ---------------------------------------------------------- */
    initImageFallbacks();

    document.addEventListener("DOMContentLoaded", function () {
        initPageLoader();
        initPageTransitions();
        initScrollUI();
        initMagneticButtons();
        initNavbar();
        initSearchOverlay();
        initSlideDrawers();
        updateBagBadges();
        initWishlistControls();
        initInlineCardSizeAdd();
        initLookbookHotspots();
        initCollectionsShowcase();
        initShopPage();
        initProductPage();
        initDropsPage();
        initLookbookPage();
        initJournalPage();
        initStyleStudio();
        initCartPage();
        initContactForm();
        initNewsletterForms();
        initWaitlistForms();
        initQuickView();
        initBreadcrumbSchema();
        initFooterAccordion();
        initRevealAnimations();
        refreshWishlistButtons();
    });
})();
