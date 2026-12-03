/**
 * AESTYLIA — Interactive Storefront Engine
 * Pure vanilla JS, GitHub Pages compatible, localStorage cart persistence.
 */
(function () {
    "use strict";

    var BAG_KEY = "aestylia-bag";
    var LOADER_SESSION_KEY = "aestylia-loader-seen";
    var products = window.AESTYLIA_PRODUCTS || [];
    var config = window.AESTYLIA_CONFIG || { currency: "₹" };

    function prefersReducedMotion() {
        return Boolean(
            window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        );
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

    function saveBag(bag) {
        try {
            localStorage.setItem(BAG_KEY, JSON.stringify(bag));
        } catch (err) {
            // Ignore storage quota errors gracefully
        }
        updateBagBadges(bag);
    }

    function getBagCount(bag) {
        var items = bag || getBag();
        return items.reduce(function (total, item) {
            return total + Math.max(1, Number(item.quantity) || 1);
        }, 0);
    }

    var lastBagCount = null;

    function updateBagBadges(bag) {
        var count = getBagCount(bag);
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
    function renderProductCardHTML(product, index) {
        var delay = (typeof index === "number" ? (index % 3) * 0.07 : 0).toFixed(2);
        var secondaryHTML = product.secondaryImage
            ? '<img src="' + product.secondaryImage + '" alt="" class="product-img-secondary" aria-hidden="true" loading="lazy">'
            : "";

        var sizesHTML = (product.sizes || ["S", "M", "L", "XL"]).map(function (size) {
            return '<button type="button" class="card-size-pick" data-add-id="' + product.id + '" data-size="' + size + '">' + size + "</button>";
        }).join("");

        return (
            '<article class="product-card card-enter" style="animation-delay:' + delay + 's">' +
            '  <a href="product.html?id=' + encodeURIComponent(product.id) + '" class="product-card-link">' +
            '    <div class="product-media">' +
            '      <img src="' + product.image + '" alt="' + product.imageAlt + '" class="product-img-primary" loading="lazy">' +
            secondaryHTML +
            '      <div class="product-hover-bar" aria-hidden="true">' +
            "        <span>" + product.index + " · " + product.categoryLabel + "</span>" +
            "        <span>VIEW PIECE ↗</span>" +
            "      </div>" +
            "    </div>" +
            '    <div class="product-meta">' +
            '      <p class="product-meta-eyebrow">' + product.index + " · " + product.collectionLabel + "</p>" +
            '      <div class="product-meta-top">' +
            "        <h3>" + product.name + "</h3>" +
            '        <span class="product-card-price">' + formatPrice(product.price) + "</span>" +
            "      </div>" +
            "    </div>" +
            "  </a>" +
            '  <div class="product-card-actions">' +
            '    <button type="button" class="card-action-btn is-accent" data-add-trigger="' + product.id + '" aria-expanded="false">ADD TO BAG</button>' +
            '    <button type="button" class="card-action-btn" data-quick-id="' + product.id + '">QUICK VIEW</button>' +
            "  </div>" +
            '  <div class="card-size-strip" data-size-strip="' + product.id + '" hidden aria-label="Select size for ' + product.name + '">' +
            sizesHTML +
            '    <button type="button" class="card-size-cancel" data-size-close="' + product.id + '" aria-label="Close size selector">×</button>' +
            "  </div>" +
            "</article>"
        );
    }

    function initInlineCardSizeAdd() {
        function closeAllStrips(exceptId) {
            document.querySelectorAll("[data-size-strip]").forEach(function (strip) {
                if (exceptId && strip.getAttribute("data-size-strip") === exceptId) return;
                strip.hidden = true;
            });
            document.querySelectorAll("[data-add-trigger]").forEach(function (btn) {
                if (exceptId && btn.getAttribute("data-add-trigger") === exceptId) return;
                btn.setAttribute("aria-expanded", "false");
            });
        }

        document.addEventListener("click", function (event) {
            if (!(event.target instanceof HTMLElement)) return;

            var trigger = event.target.closest("[data-add-trigger]");
            if (trigger) {
                var id = trigger.getAttribute("data-add-trigger");
                var card = trigger.closest(".product-card");
                var strip = card ? card.querySelector('[data-size-strip="' + id + '"]') : null;
                if (!strip) return;

                var willOpen = strip.hidden;
                closeAllStrips(willOpen ? id : null);
                strip.hidden = !willOpen;
                trigger.setAttribute("aria-expanded", willOpen ? "true" : "false");
                if (willOpen) {
                    var firstSize = strip.querySelector(".card-size-pick");
                    if (firstSize) firstSize.focus();
                }
                return;
            }

            var sizePick = event.target.closest("[data-add-id][data-size]");
            if (sizePick) {
                var productId = sizePick.getAttribute("data-add-id");
                var size = sizePick.getAttribute("data-size");
                if (addItemToBag(productId, size, 1)) {
                    closeAllStrips();
                }
                return;
            }

            var cancelBtn = event.target.closest("[data-size-close]");
            if (cancelBtn) {
                var closeId = cancelBtn.getAttribute("data-size-close");
                var parentCard = cancelBtn.closest(".product-card");
                closeAllStrips();
                var origTrigger = parentCard ? parentCard.querySelector('[data-add-trigger="' + closeId + '"]') : null;
                if (origTrigger) origTrigger.focus();
            }
        });
    }

    /* ----------------------------------------------------------
       SHOP PAGE: FILTERS (CATEGORY + PRICE) & SORTING
    ---------------------------------------------------------- */
    function initShopPage() {
        var grid = document.getElementById("shop-grid");
        if (!grid) return;

        var filterButtons = document.querySelectorAll(".filter-btn");
        var priceSelect = document.getElementById("shop-price");
        var sortSelect = document.getElementById("shop-sort");
        var countEl = document.getElementById("shop-count");

        var params = new URLSearchParams(window.location.search);
        var rawCat = (params.get("category") || "all").toLowerCase();
        if (rawCat === "oversized") rawCat = "streetwear";
        var validCategories = ["all", "tshirts", "essentials", "graphic", "streetwear"];
        var activeCategory = validCategories.indexOf(rawCat) !== -1 ? rawCat : "all";
        var activePrice = "all";
        var activeSort = "featured";

        function updateFilterButtons() {
            filterButtons.forEach(function (btn) {
                var isMatch = btn.dataset.category === activeCategory;
                btn.classList.toggle("is-active", isMatch);
                btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
            });
        }

        function matchesCategory(item) {
            if (activeCategory === "all") return true;
            if (activeCategory === "tshirts") return item.fitType === "tshirts";
            return item.category === activeCategory;
        }

        function matchesPrice(item) {
            if (activePrice === "under-900") return item.price < 900;
            if (activePrice === "900-plus") return item.price >= 900;
            return true;
        }

        function renderShop() {
            var filtered = products.filter(function (item) {
                return matchesCategory(item) && matchesPrice(item);
            });

            if (activeSort === "price-asc") {
                filtered.sort(function (a, b) { return a.price - b.price; });
            } else if (activeSort === "price-desc") {
                filtered.sort(function (a, b) { return b.price - a.price; });
            } else {
                filtered.sort(function (a, b) { return a.featuredOrder - b.featuredOrder; });
            }

            if (countEl) {
                var label = filtered.length === 1 ? "PIECE" : "PIECES";
                countEl.textContent = "SHOWING " + String(filtered.length).padStart(2, "0") + " OF " + String(products.length).padStart(2, "0") + " " + label;
            }

            if (filtered.length === 0) {
                grid.innerHTML =
                    '<div class="shop-empty">' +
                    '  <p class="eyebrow">NO MATCHES</p>' +
                    "  <h3>NO PIECES MATCH THIS FILTER.</h3>" +
                    "  <p>Adjust your category or price selection to view the full DROP 001 edit.</p>" +
                    '  <button type="button" class="btn btn-primary" id="shop-reset-filters">RESET FILTERS</button>' +
                    "</div>";
                var resetBtn = document.getElementById("shop-reset-filters");
                if (resetBtn) {
                    resetBtn.addEventListener("click", function () {
                        activeCategory = "all";
                        activePrice = "all";
                        activeSort = "featured";
                        if (priceSelect) priceSelect.value = "all";
                        if (sortSelect) sortSelect.value = "featured";
                        updateFilterButtons();
                        renderShop();
                    });
                }
                return;
            }

            grid.innerHTML = filtered.map(renderProductCardHTML).join("");
        }

        filterButtons.forEach(function (btn) {
            btn.addEventListener("click", function () {
                activeCategory = btn.dataset.category || "all";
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

        var imgEl = document.getElementById("product-image");
        var thumbsWrap = document.getElementById("product-gallery-thumbs");
        var gallery = (product.gallery && product.gallery.length)
            ? product.gallery
            : [{ src: product.image, alt: product.imageAlt, label: "Studio View" }];

        function setGalleryIndex(idx) {
            var entry = gallery[idx] || gallery[0];
            if (!imgEl || !entry) return;

            imgEl.classList.add("is-switching");
            setTimeout(function () {
                imgEl.src = entry.src;
                imgEl.alt = entry.alt;
                imgEl.classList.remove("is-switching");
            }, 110);

            if (thumbsWrap) {
                thumbsWrap.querySelectorAll(".gallery-thumb").forEach(function (thumb, tIdx) {
                    var active = tIdx === idx;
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
                    '  <img src="' + entry.src + '" alt="' + entry.label + '">' +
                    '  <span class="gallery-thumb-label">' + num + " / " + entry.label + "</span>" +
                    "</button>"
                );
            }).join("");

            thumbsWrap.addEventListener("click", function (event) {
                if (!(event.target instanceof HTMLElement)) return;
                var thumbBtn = event.target.closest("[data-gallery-index]");
                if (!thumbBtn) return;
                var idx = Number(thumbBtn.getAttribute("data-gallery-index"));
                setGalleryIndex(idx);
            });
        }

        var catLabel = document.getElementById("product-category");
        var nameEl = document.getElementById("product-name");
        var priceEl = document.getElementById("product-price");
        var btnPriceEl = document.getElementById("button-price");
        var descEl = document.getElementById("product-description");
        var colorEl = document.getElementById("product-color-label");

        if (catLabel) catLabel.textContent = product.drop + " / " + product.categoryLabel;
        if (nameEl) nameEl.textContent = product.name;
        if (priceEl) priceEl.textContent = formatPrice(product.price);
        if (btnPriceEl) btnPriceEl.textContent = formatPrice(product.price);
        if (descEl) descEl.textContent = product.description;
        if (colorEl) colorEl.textContent = product.colorLabel;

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

        sizeButtons.forEach(function (button) {
            button.addEventListener("click", function () {
                sizeButtons.forEach(function (btn) {
                    btn.classList.remove("selected");
                    btn.setAttribute("aria-pressed", "false");
                });

                button.classList.add("selected");
                button.setAttribute("aria-pressed", "true");
                selectedSize = button.dataset.size || "";

                if (sizeGroup) sizeGroup.classList.remove("has-error");
                if (messageEl) {
                    messageEl.className = "product-message";
                    messageEl.textContent = "Selected size: " + selectedSize;
                }
            });
        });

        var addBtn = document.getElementById("add-to-bag");
        if (addBtn) {
            addBtn.addEventListener("click", function () {
                if (!selectedSize) {
                    if (sizeGroup) sizeGroup.classList.add("has-error");
                    if (messageEl) {
                        messageEl.className = "product-message is-error";
                        messageEl.textContent = "Please select a size (S, M, L, or XL) before adding to your bag.";
                    }
                    if (sizeButtons[0]) sizeButtons[0].focus();
                    return;
                }

                addItemToBag(product.id, selectedSize, selectedQty);
                flashAddedButton(addBtn, "ADDED TO BAG ✓", function () {
                    updateProductQtyUI(false);
                });

                if (messageEl) {
                    messageEl.className = "product-message is-success";
                    var qtyLabel = selectedQty > 1 ? " × " + selectedQty : "";
                    messageEl.innerHTML =
                        "Added " + product.name + " (Size " + selectedSize + qtyLabel + ") to your bag. " +
                        '<a href="cart.html" class="inline-bag-link">View Bag ↗</a>';
                }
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
       CART PAGE: RENDER, QUANTITY, REMOVE, SUMMARY
    ---------------------------------------------------------- */
    function initCartPage() {
        var container = document.getElementById("cart-products");
        if (!container) return;

        var subtotalEl = document.getElementById("subtotal");
        var totalEl = document.getElementById("total");
        var itemsCountEl = document.getElementById("summary-items-count");
        var checkoutBtn = document.getElementById("checkout-button");
        var checkoutNote = document.getElementById("checkout-feedback");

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
                        '    <img src="' + imageSrc + '" alt="' + imageAlt + '">' +
                        "  </a>" +
                        '  <div class="cart-item-details">' +
                        '    <div class="cart-item-top">' +
                        "      <div>" +
                        '        <p class="cart-item-cat">' + categoryLabel + "</p>" +
                        '        <h3><a href="product.html?id=' + encodeURIComponent(item.id) + '">' + item.name + "</a></h3>" +
                        '        <p class="cart-item-size">SIZE: <strong>' + item.size + "</strong></p>" +
                        "      </div>" +
                        '      <strong class="cart-item-line-price">' + formatPrice(lineTotal) + "</strong>" +
                        "    </div>" +
                        '    <div class="cart-item-actions">' +
                        '      <div class="qty-stepper" aria-label="Quantity for ' + item.name + " size " + item.size + '">' +
                        '        <button type="button" class="qty-btn" data-action="decrease" data-index="' + index + '" aria-label="Decrease quantity"' + decDisabled + ">−</button>" +
                        '        <span class="qty-value" aria-live="polite">' + qty + "</span>" +
                        '        <button type="button" class="qty-btn" data-action="increase" data-index="' + index + '" aria-label="Increase quantity">+</button>' +
                        "      </div>" +
                        '      <span class="unit-price-note">' + formatPrice(item.price) + " each</span>" +
                        '      <button type="button" class="remove-item" data-index="' + index + '" data-item-id="' + item.id + '" data-item-size="' + item.size + '">REMOVE</button>' +
                        "    </div>" +
                        "  </div>" +
                        "</article>"
                    );
                }).join("");
            }

            var totalQty = getBagCount(bag);
            var subtotal = bag.reduce(function (sum, item) {
                return sum + Number(item.price) * Math.max(1, Number(item.quantity) || 1);
            }, 0);

            if (itemsCountEl) {
                itemsCountEl.textContent = String(totalQty) + (totalQty === 1 ? " item" : " items");
            }
            if (subtotalEl) subtotalEl.textContent = formatPrice(subtotal);
            if (totalEl) totalEl.textContent = formatPrice(subtotal);

            if (checkoutBtn) {
                checkoutBtn.disabled = bag.length === 0;
            }
        }

        container.addEventListener("click", function (event) {
            var target = event.target;
            if (!(target instanceof HTMLElement)) return;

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

        if (checkoutBtn) {
            checkoutBtn.addEventListener("click", function () {
                if (checkoutNote) {
                    checkoutNote.hidden = false;
                    checkoutNote.textContent =
                        "Online checkout is not active yet. No payment has been processed and no order has been placed.";
                }
            });
        }

        renderCart();
    }

    /* ----------------------------------------------------------
       CONTACT PAGE: VALIDATION & HONEST PREVIEW FEEDBACK
    ---------------------------------------------------------- */
    function initContactForm() {
        var form = document.getElementById("contact-form");
        if (!form) return;

        var nameInput = document.getElementById("name");
        var emailInput = document.getElementById("email");
        var subjectInput = document.getElementById("subject");
        var messageInput = document.getElementById("message");
        var statusEl = document.getElementById("form-message");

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
                if (statusEl) {
                    statusEl.className = "form-feedback is-error";
                    statusEl.textContent = "Please review the highlighted fields before submitting.";
                }
                return;
            }

            if (statusEl) {
                statusEl.className = "form-feedback is-notice";
                statusEl.textContent =
                    "Form preview verified for " + nameVal + ". Note: This contact form is currently unconfigured, so your message has not been sent or stored.";
            }
            form.reset();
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
            if (!(event.target instanceof HTMLElement)) {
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
            if (event.target instanceof HTMLElement && event.target.matches("[data-magnetic]")) {
                event.target.style.transform = "";
            }
        }, true);
    }

    /* ----------------------------------------------------------
       SMART PAGE LOADER (SKIP IF ALREADY SEEN OR READY)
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

        if (prefersReducedMotion() || alreadySeen || document.readyState === "complete") {
            if (loader.parentNode) loader.parentNode.removeChild(loader);
            return;
        }

        setTimeout(function () {
            loader.classList.add("is-done");
            setTimeout(function () {
                if (loader.parentNode) loader.parentNode.removeChild(loader);
            }, 450);
        }, 360);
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
            if (!(event.target instanceof HTMLElement)) return;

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
                if (!(event.target instanceof HTMLElement)) return;
                var btn = event.target.closest("[data-qv-view]");
                if (!btn) return;
                setQuickViewMedia(Number(btn.getAttribute("data-qv-view")));
            });
        }

        function open(product, trigger) {
            currentProduct = product;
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
            if (!(event.target instanceof HTMLElement)) return;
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
       CATALOGUE SEARCH OVERLAY DRAWER
    ---------------------------------------------------------- */
    function initSearchOverlay() {
        var triggers = document.querySelectorAll("[data-search-open]");
        if (!triggers.length) return;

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
            '    <input type="search" id="search-input" class="search-input" placeholder="Search AE Core Tee, Perspective, Oversized..." aria-label="Search collection" autocomplete="off">' +
            '    <button type="button" class="search-clear-btn" id="search-clear-btn" hidden>CLEAR</button>' +
            "  </form>" +
            '  <div class="search-quick-filters" aria-label="Quick collection queries">' +
            '    <button type="button" class="search-quick-btn" data-search-term="">All Drop 001</button>' +
            '    <button type="button" class="search-quick-btn" data-search-term="Essentials">Essentials</button>' +
            '    <button type="button" class="search-quick-btn" data-search-term="Graphic">Graphic</button>' +
            '    <button type="button" class="search-quick-btn" data-search-term="Oversized">Oversized</button>' +
            "  </div>" +
            '  <div class="search-results-grid" id="search-results" aria-live="polite"></div>' +
            "</div>";

        document.body.appendChild(backdrop);
        document.body.appendChild(overlay);

        var input = document.getElementById("search-input");
        var clearBtn = document.getElementById("search-clear-btn");
        var closeBtn = document.getElementById("search-close-btn");
        var resultsEl = document.getElementById("search-results");
        var lastTrigger = null;

        function renderResults(rawQuery) {
            var q = (rawQuery || "").trim().toLowerCase();
            if (clearBtn) clearBtn.hidden = q.length === 0;

            var matched = products.filter(function (p) {
                if (!q) return true;
                var haystack = [
                    p.name,
                    p.categoryLabel,
                    p.collectionLabel,
                    p.colorLabel,
                    p.description,
                    p.drop,
                    p.fitType
                ].join(" ").toLowerCase();
                return haystack.indexOf(q) !== -1;
            });

            if (!resultsEl) return;
            if (matched.length === 0) {
                resultsEl.innerHTML =
                    '<p class="search-empty">No pieces in DROP 001 match "' +
                    q.replace(/[<>&"]/g, "") +
                    '". Try Essentials, Graphic, or Oversized.</p>';
                return;
            }

            resultsEl.innerHTML = matched.map(function (item) {
                return (
                    '<a href="product.html?id=' + encodeURIComponent(item.id) + '" class="search-result-card">' +
                    '  <img src="' + item.image + '" alt="' + item.imageAlt + '" width="76" height="98">' +
                    "  <div>" +
                    '    <p class="search-result-cat">' + item.index + " · " + item.categoryLabel + "</p>" +
                    '    <p class="search-result-name">' + item.name + "</p>" +
                    '    <p class="search-result-price">' + formatPrice(item.price) + "</p>" +
                    "  </div>" +
                    "</a>"
                );
            }).join("");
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

        if (clearBtn && input) {
            clearBtn.addEventListener("click", function () {
                input.value = "";
                renderResults("");
                input.focus();
            });
        }

        overlay.querySelectorAll("[data-search-term]").forEach(function (btn) {
            btn.addEventListener("click", function () {
                var term = btn.getAttribute("data-search-term") || "";
                if (input) {
                    input.value = term;
                    input.focus();
                }
                renderResults(term);
            });
        });

        var form = document.getElementById("search-form");
        if (form) {
            form.addEventListener("submit", function (event) {
                event.preventDefault();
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
                event.target instanceof HTMLElement &&
                !/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)
            ) {
                event.preventDefault();
                openSearch(triggers[0]);
            }
        });
    }

    /* ----------------------------------------------------------
       BOOT
    ---------------------------------------------------------- */
    document.addEventListener("DOMContentLoaded", function () {
        initPageLoader();
        initPageTransitions();
        initScrollUI();
        initMagneticButtons();
        initNavbar();
        initSearchOverlay();
        updateBagBadges();
        initInlineCardSizeAdd();
        initCollectionsShowcase();
        initShopPage();
        initProductPage();
        initCartPage();
        initContactForm();
        initQuickView();
        initRevealAnimations();
    });
})();
