/**
 * AESTYLIA — Core Interactive Storefront Logic
 * Pure vanilla JS, GitHub Pages compatible, localStorage cart persistence.
 */
(function () {
    "use strict";

    var BAG_KEY = "aestylia-bag";
    var products = window.AESTYLIA_PRODUCTS || [];
    var config = window.AESTYLIA_CONFIG || { currency: "₹" };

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

        // Normalize legacy items & merge duplicate (id + size) entries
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

    function updateBagBadges(bag) {
        var count = getBagCount(bag);
        var badges = document.querySelectorAll("[data-bag-count], #bag-count");
        badges.forEach(function (el) {
            el.textContent = String(count);
        });
    }

    function addItemToBag(productId, size) {
        var product = getProductById(productId);
        if (!product || !size) return false;

        var bag = getBag();
        var found = false;

        for (var i = 0; i < bag.length; i++) {
            if (bag[i].id === product.id && bag[i].size === size) {
                bag[i].quantity += 1;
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
                quantity: 1
            });
        }

        saveBag(bag);
        return true;
    }

    /* ----------------------------------------------------------
       ANNOUNCEMENT BAR & HEADER SCROLL / MOBILE DRAWER
    ---------------------------------------------------------- */
    function initAnnouncement() {
        var bar = document.querySelector("[data-announcement]");
        if (bar && config.announcement) {
            bar.textContent = config.announcement;
        }
    }

    function initNavbar() {
        var header = document.querySelector(".site-header");
        var toggle = document.getElementById("nav-toggle");
        var drawer = document.getElementById("mobile-drawer");
        var closeBtn = document.getElementById("drawer-close");
        var backdrop = document.getElementById("drawer-backdrop");

        if (header) {
            var onScroll = function () {
                if (window.scrollY > 12) {
                    header.classList.add("is-scrolled");
                } else {
                    header.classList.remove("is-scrolled");
                }
            };
            window.addEventListener("scroll", onScroll, { passive: true });
            onScroll();
        }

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
       PRODUCT CARD HTML TEMPLATE
    ---------------------------------------------------------- */
    function renderProductCardHTML(product) {
        return (
            '<article class="product-card reveal is-visible">' +
            '  <a href="product.html?id=' + encodeURIComponent(product.id) + '" class="product-card-link">' +
            '    <div class="product-media">' +
            '      <span class="product-tag">' + product.index + " / " + product.categoryLabel + "</span>" +
            '      <img src="' + product.image + '" alt="' + product.imageAlt + '" width="900" height="1200" loading="lazy">' +
            '      <span class="product-cta-pill" aria-hidden="true">VIEW PIECE ↗</span>' +
            "    </div>" +
            '    <div class="product-meta">' +
            '      <div class="product-meta-top">' +
            "        <h3>" + product.name + "</h3>" +
            '        <span class="product-card-price">' + formatPrice(product.price) + "</span>" +
            "      </div>" +
            '      <p class="product-card-category">' + product.collectionLabel + "</p>" +
            "    </div>" +
            "  </a>" +
            "</article>"
        );
    }

    /* ----------------------------------------------------------
       SHOP PAGE: FILTERS & SORTING
    ---------------------------------------------------------- */
    function initShopPage() {
        var grid = document.getElementById("shop-grid");
        if (!grid) return;

        var filterButtons = document.querySelectorAll(".filter-btn");
        var sortSelect = document.getElementById("shop-sort");
        var countEl = document.getElementById("shop-count");

        var params = new URLSearchParams(window.location.search);
        var initialCategory = params.get("category") || "all";
        var validCategories = ["all", "essentials", "graphic", "streetwear"];
        var activeCategory = validCategories.indexOf(initialCategory) !== -1 ? initialCategory : "all";
        var activeSort = "featured";

        function updateFilterButtons() {
            filterButtons.forEach(function (btn) {
                var isMatch = btn.dataset.category === activeCategory;
                btn.classList.toggle("is-active", isMatch);
                btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
            });
        }

        function renderShop() {
            var filtered = products.filter(function (item) {
                return activeCategory === "all" || item.category === activeCategory;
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

            grid.innerHTML = filtered.map(renderProductCardHTML).join("");
        }

        filterButtons.forEach(function (btn) {
            btn.addEventListener("click", function () {
                activeCategory = btn.dataset.category || "all";
                updateFilterButtons();
                renderShop();
            });
        });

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
       PRODUCT PAGE: DETAILS, SIZING, ADD TO BAG, RELATED
    ---------------------------------------------------------- */
    function initProductPage() {
        var pageEl = document.getElementById("product-page");
        if (!pageEl) return;

        var params = new URLSearchParams(window.location.search);
        var requestedId = params.get("id") || "core";
        var product = getProductById(requestedId) || getProductById("core");
        if (!product) return;

        var selectedSize = "";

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
        if (imgEl) {
            imgEl.src = product.image;
            imgEl.alt = product.imageAlt;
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

                addItemToBag(product.id, selectedSize);

                if (messageEl) {
                    messageEl.className = "product-message is-success";
                    messageEl.innerHTML =
                        "Added " + product.name + " (Size " + selectedSize + ") to your bag. " +
                        '<a href="cart.html" class="inline-bag-link">View Bag ↗</a>';
                }
            });
        }

        // Accordion toggles
        document.querySelectorAll(".accordion-trigger").forEach(function (trigger) {
            trigger.addEventListener("click", function () {
                var expanded = trigger.getAttribute("aria-expanded") === "true";
                var panelId = trigger.getAttribute("aria-controls");
                var panel = panelId ? document.getElementById(panelId) : null;
                trigger.setAttribute("aria-expanded", expanded ? "false" : "true");
                if (panel) {
                    panel.hidden = expanded;
                }
            });
        });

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
                    '  <p class="eyebrow">EMPTY SELECTION</p>' +
                    "  <h2>YOUR BAG IS EMPTY.</h2>" +
                    "  <p>Explore DROP 001 to find a piece that reflects your perspective.</p>" +
                    '  <a href="shop.html" class="btn btn-primary">EXPLORE THE COLLECTION ↗</a>' +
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
                        '<article class="cart-item">' +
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
                        '      <button type="button" class="remove-item" data-index="' + index + '">REMOVE</button>' +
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
                return;
            }

            var removeBtn = target.closest(".remove-item");
            if (removeBtn) {
                var removeIdx = Number(removeBtn.getAttribute("data-index"));
                var updated = getBag();
                updated.splice(removeIdx, 1);
                saveBag(updated);
                renderCart();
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
        var nodes = document.querySelectorAll(".reveal");
        if (!nodes.length) return;

        var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduceMotion || !("IntersectionObserver" in window)) {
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
            observer.observe(el);
        });
    }

    /* ----------------------------------------------------------
       BOOT
    ---------------------------------------------------------- */
    document.addEventListener("DOMContentLoaded", function () {
        initAnnouncement();
        initNavbar();
        updateBagBadges();
        initShopPage();
        initProductPage();
        initCartPage();
        initContactForm();
        initRevealAnimations();
    });
})();
