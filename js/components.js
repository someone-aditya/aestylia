/**
 * AESTYLIA — 21st.dev Inspired Interactive Component System
 * Pure vanilla JS + WebGL2 (zero external runtime dependencies, GitHub Pages & Node/Express compatible).
 *
 * Components:
 *  1. Animated Shader Hero (WebGL2/WebGL1 GLSL fluid backdrop + reduced-motion & CSS fallback)
 *  2. Product Rail Gallery (1D spring/collision hanger physics, multi-angle flip, keyboard & touch)
 *  3. Checkout Credit Card Preview (3D flip preview & validation, strictly non-submittable without gateway)
 *  5. Slide Tabs (smooth sliding indicator pill with hover preview & keyboard arrow support)
 *  6 & 7. Cohesive Motion + Beam Wordmark Footer (curtain reveal, diagonal light beam, pointer glow)
 *  8. Container Scroll Animation (3D perspective scroll-driven editorial campaign frame)
 *  9. Collapsible Sidebar Dashboard (collapsible desktop rail, mobile drawer, surface mode & settings)
 */
(function () {
    "use strict";

    function prefersReducedMotion() {
        return Boolean(
            window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        );
    }

    function clamp(val, min, max) {
        return Math.max(min, Math.min(max, val));
    }

    function escapeHTML(value) {
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    /* ==========================================================
       1. ANIMATED SHADER HERO (WebGL2 / WebGL1)
    ========================================================== */
    function initAnimatedShaderHero() {
        var canvas = document.getElementById("hero-shader-canvas");
        if (!canvas) return;
        var heroSection = canvas.closest(".hero") || canvas.parentElement;

        var gl = null;
        var isWebGL2 = false;
        try {
            gl = canvas.getContext("webgl2", {
                alpha: false,
                antialias: false,
                depth: false,
                stencil: false,
                powerPreference: "low-power"
            });
            if (gl) {
                isWebGL2 = true;
            } else {
                gl = canvas.getContext("webgl", {
                    alpha: false,
                    antialias: false,
                    depth: false,
                    stencil: false
                });
            }
        } catch (err) {
            gl = null;
        }

        if (!gl) {
            if (heroSection) heroSection.classList.add("has-shader-fallback");
            return;
        }

        var vertSrc = isWebGL2
            ? "#version 300 es\nin vec2 a_position;\nvoid main(){ gl_Position = vec4(a_position, 0.0, 1.0); }"
            : "attribute vec2 a_position;\nvoid main(){ gl_Position = vec4(a_position, 0.0, 1.0); }";

        // Fluid silk/stone shader calibrated strictly to AESTYLIA obsidian, charcoal, warm beige & cream palette
        var fragHeader = isWebGL2
            ? "#version 300 es\nprecision highp float;\nout vec4 outColor;\n"
            : "precision highp float;\n";

        var fragOut = isWebGL2 ? "outColor" : "gl_FragColor";

        var fragBody = [
            "uniform vec2 u_resolution;",
            "uniform float u_time;",
            "uniform vec2 u_pointer;",
            "",
            "float hash21(vec2 p){",
            "  p = fract(p * vec2(123.34, 456.21));",
            "  p += dot(p, p + 45.32);",
            "  return fract(p.x * p.y);",
            "}",
            "",
            "float noise(vec2 p){",
            "  vec2 i = floor(p);",
            "  vec2 f = fract(p);",
            "  vec2 u = f * f * (3.0 - 2.0 * f);",
            "  float a = hash21(i);",
            "  float b = hash21(i + vec2(1.0, 0.0));",
            "  float c = hash21(i + vec2(0.0, 1.0));",
            "  float d = hash21(i + vec2(1.0, 1.0));",
            "  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);",
            "}",
            "",
            "float fbm(vec2 p){",
            "  float v = 0.0;",
            "  float a = 0.5;",
            "  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);",
            "  for(int i = 0; i < 4; i++){",
            "    v += a * noise(p);",
            "    p = rot * p * 2.02;",
            "    a *= 0.5;",
            "  }",
            "  return v;",
            "}",
            "",
            "void main(){",
            "  vec2 uv = gl_FragCoord.xy / max(u_resolution.xy, vec2(1.0));",
            "  float aspect = u_resolution.x / max(u_resolution.y, 1.0);",
            "  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);",
            "  vec2 ptr = (u_pointer - 0.5) * vec2(aspect, 1.0);",
            "  float t = u_time * 0.14;",
            "",
            "  vec2 q = vec2(fbm(p * 1.45 + vec2(0.0, t)), fbm(p * 1.45 + vec2(5.2, -t * 0.8)));",
            "  vec2 r = vec2(fbm(p * 1.85 + 1.4 * q + ptr * 0.35 + vec2(1.7, 9.2) + t * 0.4),",
            "                fbm(p * 1.85 + 1.4 * q - ptr * 0.25 + vec2(8.3, 2.8) - t * 0.35));",
            "  float f = fbm(p * 1.65 + 1.6 * r);",
            "",
            "  // Diagonal light ribbon & soft atelier folds",
            "  float ribbon = smoothstep(0.32, 0.88, f);",
            "  float fold = pow(clamp(1.0 - abs(p.y * 0.85 - p.x * 0.38 + (f - 0.5) * 0.9), 0.0, 1.0), 3.0);",
            "  float ptrGlow = exp(-length(p - ptr * 0.65) * 2.1) * 0.24;",
            "",
            "  // Palette: Obsidian (#0D0D0D), Charcoal (#1C1C1E), Warm Taupe (#3A352E), Beige (#D8CFC0), Cream (#F6F5F2)",
            "  vec3 colObsidian = vec3(0.051, 0.051, 0.051);",
            "  vec3 colCharcoal = vec3(0.118, 0.114, 0.110);",
            "  vec3 colTaupe    = vec3(0.275, 0.248, 0.215);",
            "  vec3 colBeige    = vec3(0.796, 0.753, 0.682);",
            "  vec3 colCream    = vec3(0.955, 0.945, 0.925);",
            "",
            "  vec3 col = mix(colObsidian, colCharcoal, clamp(f * 1.25, 0.0, 1.0));",
            "  col = mix(col, colTaupe, ribbon * 0.72);",
            "  col = mix(col, colBeige, fold * 0.42 + ptrGlow * 0.55);",
            "  col += colCream * pow(fold, 2.2) * 0.16;",
            "",
            "  // Editorial vignette keeping left headline area deep and legible",
            "  float leftScrim = smoothstep(0.85, 0.15, uv.x) * 0.32;",
            "  float vig = smoothstep(1.35, 0.32, length(p));",
            "  col *= mix(0.62, 1.0, vig);",
            "  col = mix(col, colObsidian, leftScrim);",
            "",
            "  // Subtle film grain",
            "  float grain = (hash21(gl_FragCoord.xy + fract(u_time)) - 0.5) * 0.022;",
            "  " + fragOut + " = vec4(clamp(col + grain, 0.0, 1.0), 1.0);",
            "}"
        ].join("\n");

        function compileShader(type, source) {
            var shader = gl.createShader(type);
            if (!shader) return null;
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
                gl.deleteShader(shader);
                return null;
            }
            return shader;
        }

        var vs = compileShader(gl.VERTEX_SHADER, vertSrc);
        var fs = compileShader(gl.FRAGMENT_SHADER, fragHeader + fragBody);
        if (!vs || !fs) {
            if (heroSection) heroSection.classList.add("has-shader-fallback");
            return;
        }

        var program = gl.createProgram();
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            if (heroSection) heroSection.classList.add("has-shader-fallback");
            return;
        }

        gl.useProgram(program);

        var buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
            gl.STATIC_DRAW
        );

        var posLoc = gl.getAttribLocation(program, "a_position");
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        var resLoc = gl.getUniformLocation(program, "u_resolution");
        var timeLoc = gl.getUniformLocation(program, "u_time");
        var ptrLoc = gl.getUniformLocation(program, "u_pointer");

        var pointer = { x: 0.62, y: 0.45, tx: 0.62, ty: 0.45 };
        var isVisible = true;
        var rafId = null;
        var startTime = performance.now();

        function resize() {
            var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            var rect = canvas.getBoundingClientRect();
            var w = Math.max(2, Math.floor(rect.width * dpr));
            var h = Math.max(2, Math.floor(rect.height * dpr));
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
            }
            gl.viewport(0, 0, canvas.width, canvas.height);
        }

        function renderFrame(now) {
            pointer.x += (pointer.tx - pointer.x) * 0.06;
            pointer.y += (pointer.ty - pointer.y) * 0.06;

            gl.uniform2f(resLoc, canvas.width, canvas.height);
            gl.uniform1f(timeLoc, (now - startTime) * 0.001);
            gl.uniform2f(ptrLoc, pointer.x, 1.0 - pointer.y);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
        }

        function loop(now) {
            if (!isVisible || document.hidden || prefersReducedMotion()) {
                rafId = null;
                return;
            }
            renderFrame(now);
            rafId = requestAnimationFrame(loop);
        }

        function startLoop() {
            resize();
            if (prefersReducedMotion()) {
                renderFrame(startTime + 4200);
                return;
            }
            if (!rafId && isVisible && !document.hidden) {
                rafId = requestAnimationFrame(loop);
            }
        }

        if (heroSection) {
            heroSection.addEventListener("pointermove", function (event) {
                var rect = heroSection.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                pointer.tx = clamp((event.clientX - rect.left) / rect.width, 0, 1);
                pointer.ty = clamp((event.clientY - rect.top) / rect.height, 0, 1);
            }, { passive: true });
        }

        if ("IntersectionObserver" in window && heroSection) {
            var io = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    isVisible = entry.isIntersecting;
                    if (isVisible) startLoop();
                });
            }, { threshold: 0.05 });
            io.observe(heroSection);
        }

        window.addEventListener("resize", resize, { passive: true });
        document.addEventListener("visibilitychange", function () {
            if (!document.hidden && isVisible) startLoop();
        });

        startLoop();
    }

    /* ==========================================================
       2. PRODUCT RAIL GALLERY (1D Physics Rack + Showroom Stage)
    ========================================================== */
    function initProductRailGallery() {
        var root = document.getElementById("product-rail-gallery");
        if (!root) return;

        var products = Array.isArray(window.AESTYLIA_PRODUCTS) ? window.AESTYLIA_PRODUCTS : [];
        if (!products.length) return;

        var track = root.querySelector("[data-rail-track]");
        var stage = root.querySelector("[data-rail-stage]");
        if (!track || !stage) return;

        var activeIndex = 0;
        var activeViewIndex = 0; // 0 = Editorial/Front, 1 = Clean Profile, 2 = Label/Back Detail, 3 = Flat-Lay
        var selectedSize = "M";

        var itemsState = products.map(function (product, idx) {
            var count = products.length;
            var pct = count === 1 ? 50 : 20 + (idx * 60) / (count - 1);
            return {
                product: product,
                homeX: pct,
                x: pct,
                vx: 0,
                tilt: 0,
                el: null,
                isDragging: false,
                flipped: false
            };
        });

        function getViewEntry(product, viewIdx) {
            var gallery = Array.isArray(product.gallery) && product.gallery.length
                ? product.gallery
                : [{ src: product.image, alt: product.imageAlt || product.name, label: "Studio View" }];
            var safeIdx = ((viewIdx % gallery.length) + gallery.length) % gallery.length;
            return {
                entry: gallery[safeIdx],
                index: safeIdx,
                total: gallery.length,
                gallery: gallery
            };
        }

        function renderRailHangers() {
            track.innerHTML = itemsState.map(function (st, idx) {
                var p = st.product;
                var galleryInfo = getViewEntry(p, 0);
                var altEntry = getViewEntry(p, 1);
                var priceStr = "₹" + Number(p.price || 0).toLocaleString("en-IN");
                var isSelected = idx === activeIndex;
                return (
                    '<div class="rail-hanger-unit' + (isSelected ? " is-selected" : "") + '"' +
                    ' data-rail-idx="' + idx + '"' +
                    ' role="option"' +
                    ' aria-selected="' + (isSelected ? "true" : "false") + '"' +
                    ' tabindex="' + (isSelected ? "0" : "-1") + '"' +
                    ' aria-label="' + escapeHTML(p.name + " — " + priceStr + ". Press Enter to inspect or drag along rail.") + '">' +
                        '<div class="rail-hook" aria-hidden="true">' +
                            '<span class="rail-hook-ring"></span>' +
                            '<span class="rail-hook-stem"></span>' +
                        '</div>' +
                        '<div class="rail-hanger-shoulders" aria-hidden="true">' +
                            '<svg viewBox="0 0 180 34" fill="none">' +
                                '<path d="M90 2 L90 10 L16 30 C11 31.5 12 33 17 33 L163 33 C168 33 169 31.5 164 30 L90 10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
                            '</svg>' +
                        '</div>' +
                        '<div class="rail-garment-card">' +
                            '<div class="rail-garment-media">' +
                                '<img src="' + escapeHTML(galleryInfo.entry.src) + '" alt="' + escapeHTML(galleryInfo.entry.alt) + '" class="rail-img-front" loading="lazy" draggable="false">' +
                                '<img src="' + escapeHTML(altEntry.entry.src) + '" alt="" class="rail-img-back" aria-hidden="true" loading="lazy" draggable="false">' +
                                '<span class="rail-garment-tag">' + escapeHTML(p.index || ("0" + (idx + 1))) + '</span>' +
                            '</div>' +
                            '<div class="rail-garment-caption">' +
                                '<span class="rail-garment-name">' + escapeHTML(p.name) + '</span>' +
                                '<span class="rail-garment-price tabular">' + escapeHTML(priceStr) + '</span>' +
                            '</div>' +
                        '</div>' +
                    '</div>'
                );
            }).join("");

            itemsState.forEach(function (st, idx) {
                st.el = track.querySelector('[data-rail-idx="' + idx + '"]');
            });
            applyTransforms();
        }

        function renderStage() {
            var st = itemsState[activeIndex];
            if (!st) return;
            var p = st.product;
            var viewInfo = getViewEntry(p, activeViewIndex);
            var priceStr = "₹" + Number(p.price || 0).toLocaleString("en-IN");
            var sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : ["S", "M", "L", "XL"];
            if (sizes.indexOf(selectedSize) === -1) selectedSize = sizes[0];

            var viewPillsHTML = viewInfo.gallery.map(function (g, vIdx) {
                var active = vIdx === viewInfo.index;
                return '<button type="button" class="rail-view-pill' + (active ? " is-active" : "") + '" data-rail-view="' + vIdx + '" aria-pressed="' + (active ? "true" : "false") + '">' + escapeHTML(g.label || ("View " + (vIdx + 1))) + "</button>";
            }).join("");

            var sizePillsHTML = sizes.map(function (sz) {
                var active = sz === selectedSize;
                return '<button type="button" class="rail-size-btn' + (active ? " is-active" : "") + '" data-rail-size="' + escapeHTML(sz) + '" aria-pressed="' + (active ? "true" : "false") + '">' + escapeHTML(sz) + "</button>";
            }).join("");

            var wishlisted = window.AESTYLIA_APP && typeof window.AESTYLIA_APP.getGuestWishlist === "function"
                ? window.AESTYLIA_APP.getGuestWishlist().indexOf(p.id) !== -1
                : false;

            stage.innerHTML =
                '<div class="rail-stage-visual">' +
                    '<div class="rail-stage-frame" data-rail-stage-card>' +
                        '<img src="' + escapeHTML(viewInfo.entry.src) + '" alt="' + escapeHTML(viewInfo.entry.alt) + '" id="rail-stage-img">' +
                        '<button type="button" class="rail-flip-btn" data-rail-flip aria-label="Cycle garment front, profile and detail views">' +
                            '<span>TURN GARMENT</span>' +
                            '<span aria-hidden="true">↻</span>' +
                        '</button>' +
                    '</div>' +
                    '<div class="rail-view-pills" role="group" aria-label="Garment angle selector">' +
                        viewPillsHTML +
                    '</div>' +
                '</div>' +
                '<div class="rail-stage-details">' +
                    '<div class="rail-stage-meta-top">' +
                        '<span class="eyebrow">' + escapeHTML(p.index + " · " + p.collectionLabel) + '</span>' +
                        '<span class="rail-stage-drop">' + escapeHTML(p.drop || "DROP 001") + '</span>' +
                    '</div>' +
                    '<div class="rail-stage-title-row">' +
                        '<h3>' + escapeHTML(p.name) + '</h3>' +
                        '<span class="rail-stage-price tabular">' + escapeHTML(priceStr) + '</span>' +
                    '</div>' +
                    '<p class="rail-stage-color">' + escapeHTML(p.colorLabel || "") + '</p>' +
                    '<p class="rail-stage-desc">' + escapeHTML(p.description || "") + '</p>' +
                    '<p class="rail-stage-fit">' + escapeHTML(p.fitNote || "") + '</p>' +
                    '<div class="rail-stage-size-wrap">' +
                        '<span class="rail-stage-size-label">SELECT SIZE</span>' +
                        '<div class="rail-size-row" role="group" aria-label="Select garment size">' +
                            sizePillsHTML +
                        '</div>' +
                    '</div>' +
                    '<div class="rail-stage-actions">' +
                        '<button type="button" class="btn btn-primary" data-rail-add="' + escapeHTML(p.id) + '">+ ADD TO BAG (' + escapeHTML(selectedSize) + ')</button>' +
                        '<button type="button" class="wishlist-btn rail-stage-wish' + (wishlisted ? " is-active" : "") + '" data-wishlist-id="' + escapeHTML(p.id) + '" aria-pressed="' + (wishlisted ? "true" : "false") + '" aria-label="Save ' + escapeHTML(p.name) + ' to wishlist">' +
                            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 20.4s-7-4.5-9.2-8.7C1 8.3 2.8 4.5 6.8 4.5c2.1 0 3.9 1.1 5.2 2.8 1.3-1.7 3.1-2.8 5.2-2.8 4 0 5.8 3.8 4 7.2-2.2 4.2-9.2 8.7-9.2 8.7Z"/></svg>' +
                        '</button>' +
                        '<a href="product.html?id=' + encodeURIComponent(p.id) + '" class="btn btn-outline-dark">VIEW PIECE <span class="btn-arrow" aria-hidden="true">↗</span></a>' +
                    '</div>' +
                '</div>';

            if (window.AESTYLIA_APP && typeof window.AESTYLIA_APP.refreshWishlistButtons === "function") {
                window.AESTYLIA_APP.refreshWishlistButtons();
            }
        }

        function selectIndex(idx, resetView) {
            if (idx < 0 || idx >= itemsState.length) return;
            activeIndex = idx;
            if (resetView !== false) activeViewIndex = 0;

            itemsState.forEach(function (st, sIdx) {
                if (!st.el) return;
                var match = sIdx === activeIndex;
                st.el.classList.toggle("is-selected", match);
                st.el.setAttribute("aria-selected", match ? "true" : "false");
                st.el.setAttribute("tabindex", match ? "0" : "-1");
            });
            renderStage();
        }

        // 1D Spring-Damper & Hanger Collision Physics
        var physicsRaf = null;
        function applyTransforms() {
            itemsState.forEach(function (st) {
                if (!st.el) return;
                st.el.style.left = st.x.toFixed(3) + "%";
                st.el.style.setProperty("--hanger-tilt", st.tilt.toFixed(2) + "deg");
            });
        }

        function stepPhysics() {
            var activeMotion = false;
            var stiffness = 0.095;
            var damping = 0.80;
            var minGap = 15.5;

            for (var i = 0; i < itemsState.length; i++) {
                var st = itemsState[i];
                if (!st.isDragging) {
                    var force = (st.homeX - st.x) * stiffness;
                    st.vx = (st.vx + force) * damping;
                    st.x += st.vx;
                }
                var targetTilt = clamp(-st.vx * 8.5, -13, 13);
                st.tilt += (targetTilt - st.tilt) * 0.25;

                if (Math.abs(st.vx) > 0.008 || Math.abs(st.homeX - st.x) > 0.02 || Math.abs(st.tilt) > 0.05) {
                    activeMotion = true;
                } else if (!st.isDragging) {
                    st.x = st.homeX;
                    st.vx = 0;
                    st.tilt = 0;
                }
            }

            // Neighbor collision separation along rail
            for (var j = 0; j < itemsState.length - 1; j++) {
                var a = itemsState[j];
                var b = itemsState[j + 1];
                var gap = b.x - a.x;
                if (gap < minGap) {
                    var push = (minGap - gap) * 0.45;
                    if (!a.isDragging) {
                        a.x = clamp(a.x - push, 8, 92);
                        a.vx -= push * 0.25;
                    }
                    if (!b.isDragging) {
                        b.x = clamp(b.x + push, 8, 92);
                        b.vx += push * 0.25;
                    }
                    activeMotion = true;
                }
            }

            applyTransforms();

            if (activeMotion && !prefersReducedMotion()) {
                physicsRaf = requestAnimationFrame(stepPhysics);
            } else {
                physicsRaf = null;
            }
        }

        function wakePhysics() {
            if (prefersReducedMotion()) {
                itemsState.forEach(function (st) {
                    st.x = st.homeX;
                    st.vx = 0;
                    st.tilt = 0;
                });
                applyTransforms();
                return;
            }
            if (!physicsRaf) {
                physicsRaf = requestAnimationFrame(stepPhysics);
            }
        }

        renderRailHangers();
        renderStage();

        // Pointer drag + tap interaction on rail hangers
        var dragInfo = null;

        track.addEventListener("pointerdown", function (event) {
            if (!(event.target instanceof Element)) return;
            var unit = event.target.closest("[data-rail-idx]");
            if (!unit) return;
            var idx = Number(unit.getAttribute("data-rail-idx"));
            var st = itemsState[idx];
            if (!st) return;

            var trackRect = track.getBoundingClientRect();
            dragInfo = {
                idx: idx,
                startClientX: event.clientX,
                startX: st.x,
                lastClientX: event.clientX,
                trackWidth: Math.max(200, trackRect.width),
                moved: false
            };
            st.isDragging = true;
            unit.classList.add("is-dragging");
            if (typeof unit.setPointerCapture === "function") {
                try { unit.setPointerCapture(event.pointerId); } catch (e) {}
            }
        });

        track.addEventListener("pointermove", function (event) {
            if (!dragInfo) return;
            var st = itemsState[dragInfo.idx];
            if (!st) return;

            var dx = event.clientX - dragInfo.startClientX;
            if (Math.abs(dx) > 5) dragInfo.moved = true;

            var stepDx = event.clientX - dragInfo.lastClientX;
            dragInfo.lastClientX = event.clientX;

            var deltaPct = (dx / dragInfo.trackWidth) * 100;
            st.x = clamp(dragInfo.startX + deltaPct, 10, 90);
            st.vx = clamp((stepDx / dragInfo.trackWidth) * 100, -4.5, 4.5);
            wakePhysics();
        });

        function finishDrag(event) {
            if (!dragInfo) return;
            var idx = dragInfo.idx;
            var st = itemsState[idx];
            var wasMoved = dragInfo.moved;
            dragInfo = null;

            if (st) {
                st.isDragging = false;
                if (st.el) st.el.classList.remove("is-dragging");
                if (!wasMoved) {
                    if (activeIndex === idx) {
                        activeViewIndex += 1;
                        renderStage();
                    } else {
                        selectIndex(idx, true);
                    }
                    // Gentle tap swing impulse
                    st.vx += (idx % 2 === 0 ? 0.65 : -0.65);
                } else {
                    selectIndex(idx, false);
                }
                wakePhysics();
            }
        }

        track.addEventListener("pointerup", finishDrag);
        track.addEventListener("pointercancel", finishDrag);

        // Keyboard navigation (roving tabindex + arrows + Home/End + F flip)
        track.addEventListener("keydown", function (event) {
            var key = event.key;
            if (key === "ArrowRight") {
                event.preventDefault();
                var next = (activeIndex + 1) % itemsState.length;
                selectIndex(next, true);
                if (itemsState[next] && itemsState[next].el) itemsState[next].el.focus();
            } else if (key === "ArrowLeft") {
                event.preventDefault();
                var prev = (activeIndex - 1 + itemsState.length) % itemsState.length;
                selectIndex(prev, true);
                if (itemsState[prev] && itemsState[prev].el) itemsState[prev].el.focus();
            } else if (key === "Home") {
                event.preventDefault();
                selectIndex(0, true);
                if (itemsState[0] && itemsState[0].el) itemsState[0].el.focus();
            } else if (key === "End") {
                event.preventDefault();
                var last = itemsState.length - 1;
                selectIndex(last, true);
                if (itemsState[last] && itemsState[last].el) itemsState[last].el.focus();
            } else if (key === "Enter" || key === " ") {
                event.preventDefault();
                activeViewIndex += 1;
                renderStage();
            } else if (key === "f" || key === "F") {
                activeViewIndex += 1;
                renderStage();
            }
        });

        // Stage actions (view pills, flip button, size pills, add to bag)
        stage.addEventListener("click", function (event) {
            if (!(event.target instanceof Element)) return;

            var viewBtn = event.target.closest("[data-rail-view]");
            if (viewBtn) {
                activeViewIndex = Number(viewBtn.getAttribute("data-rail-view")) || 0;
                renderStage();
                return;
            }

            var flipBtn = event.target.closest("[data-rail-flip]");
            if (flipBtn) {
                activeViewIndex += 1;
                renderStage();
                return;
            }

            var sizeBtn = event.target.closest("[data-rail-size]");
            if (sizeBtn) {
                selectedSize = sizeBtn.getAttribute("data-rail-size") || "M";
                renderStage();
                return;
            }

            var addBtn = event.target.closest("[data-rail-add]");
            if (addBtn) {
                var pid = addBtn.getAttribute("data-rail-add");
                if (window.AESTYLIA_APP && typeof window.AESTYLIA_APP.addItemToBag === "function") {
                    if (window.AESTYLIA_APP.addItemToBag(pid, selectedSize, 1)) {
                        var oldText = addBtn.textContent;
                        addBtn.classList.add("is-added");
                        addBtn.textContent = "ADDED TO BAG ✓";
                        setTimeout(function () {
                            addBtn.classList.remove("is-added");
                            addBtn.textContent = oldText;
                        }, 1300);
                    }
                }
            }
        });
    }

    /* ==========================================================
       3. CHECKOUT CREDIT CARD VISUAL PREVIEW (SAFE / ZERO-STORAGE)
    ========================================================== */
    function initCheckoutCardPreview() {
        var panel = document.getElementById("co-card-preview-panel");
        if (!panel) return;

        var radioGroup = document.querySelectorAll('input[name="co-payment-method"]');
        var cardScene = panel.querySelector("[data-cc-scene]");
        var displayNumber = panel.querySelector("[data-cc-display-number]");
        var displayHolder = panel.querySelector("[data-cc-display-holder]");
        var displayExpiry = panel.querySelector("[data-cc-display-expiry]");
        var displayCvv = panel.querySelector("[data-cc-display-cvv]");
        var displayBrand = panel.querySelector("[data-cc-display-brand]");

        var inputNumber = document.getElementById("cc-preview-number");
        var inputHolder = document.getElementById("cc-preview-holder");
        var inputExpiry = document.getElementById("cc-preview-expiry");
        var inputCvv = document.getElementById("cc-preview-cvv");

        var errNumber = document.getElementById("cc-err-number");
        var errHolder = document.getElementById("cc-err-holder");
        var errExpiry = document.getElementById("cc-err-expiry");
        var errCvv = document.getElementById("cc-err-cvv");
        var statusMsg = document.getElementById("cc-preview-status");
        var clearBtn = document.getElementById("cc-preview-clear");
        var placeOrderBtn = document.getElementById("co-place-order");

        var isConfigured = Boolean(
            window.AESTYLIA_PAYMENT &&
            typeof window.AESTYLIA_PAYMENT.isRazorpayConfigured === "function" &&
            window.AESTYLIA_PAYMENT.isRazorpayConfigured()
        );

        function luhnValid(digits) {
            if (digits.length < 13 || digits.length > 19) return false;
            var sum = 0;
            var alt = false;
            for (var i = digits.length - 1; i >= 0; i--) {
                var n = parseInt(digits.charAt(i), 10);
                if (alt) {
                    n *= 2;
                    if (n > 9) n -= 9;
                }
                sum += n;
                alt = !alt;
            }
            return sum % 10 === 0;
        }

        function detectBrand(digits) {
            if (/^4/.test(digits)) return "VISA";
            if (/^(5[1-5]|2[2-7])/.test(digits)) return "MASTERCARD";
            if (/^(60|65|81|82|508)/.test(digits)) return "RUPAY";
            if (/^3[47]/.test(digits)) return "AMEX";
            return "CARD PREVIEW";
        }

        function updateCardVisual() {
            var rawNum = inputNumber ? inputNumber.value.replace(/\D/g, "").slice(0, 16) : "";
            var formatted = rawNum.replace(/(.{4})/g, "$1 ").trim();
            if (inputNumber && inputNumber.value !== formatted) {
                inputNumber.value = formatted;
            }

            if (displayNumber) {
                if (!rawNum) {
                    displayNumber.textContent = "••••  ••••  ••••  ••••";
                } else {
                    // Mask middle digits in visual preview
                    var padded = rawNum.padEnd(16, "•");
                    var masked = padded.slice(0, 4) + "  ••••  ••••  " + padded.slice(12, 16);
                    displayNumber.textContent = masked;
                }
            }
            if (displayBrand) displayBrand.textContent = detectBrand(rawNum);

            var holder = inputHolder ? inputHolder.value.trim().toUpperCase() : "";
            if (displayHolder) displayHolder.textContent = holder || "AESTYLIA MEMBER";

            var rawExp = inputExpiry ? inputExpiry.value.replace(/\D/g, "").slice(0, 4) : "";
            var fmtExp = rawExp.length > 2 ? rawExp.slice(0, 2) + "/" + rawExp.slice(2) : rawExp;
            if (inputExpiry && inputExpiry.value !== fmtExp) {
                inputExpiry.value = fmtExp;
            }
            if (displayExpiry) displayExpiry.textContent = fmtExp || "MM/YY";

            var rawCvv = inputCvv ? inputCvv.value.replace(/\D/g, "").slice(0, 4) : "";
            if (inputCvv && inputCvv.value !== rawCvv) {
                inputCvv.value = rawCvv;
            }
            if (displayCvv) displayCvv.textContent = rawCvv ? rawCvv.replace(/./g, "•") : "•••";

            // Validation feedback (client-side visual only, never submitted)
            if (errNumber) {
                if (!rawNum) errNumber.textContent = "";
                else if (rawNum.length < 13) errNumber.textContent = "Enter 13–16 card digits to preview validation.";
                else if (!luhnValid(rawNum)) errNumber.textContent = "Card number checksum does not validate.";
                else errNumber.textContent = "";
            }
            if (errHolder) {
                errHolder.textContent = (inputHolder && inputHolder.value.trim().length > 0 && inputHolder.value.trim().length < 2)
                    ? "Enter the cardholder name as shown on the card."
                    : "";
            }
            if (errExpiry) {
                if (!rawExp) {
                    errExpiry.textContent = "";
                } else if (rawExp.length < 4) {
                    errExpiry.textContent = "Enter expiry as MM/YY.";
                } else {
                    var mm = parseInt(rawExp.slice(0, 2), 10);
                    var yy = 2000 + parseInt(rawExp.slice(2, 4), 10);
                    var now = new Date();
                    var validDate = mm >= 1 && mm <= 12 && (yy > now.getFullYear() || (yy === now.getFullYear() && mm >= now.getMonth() + 1));
                    errExpiry.textContent = validDate ? "" : "Card expiry date is invalid or expired.";
                }
            }
            if (errCvv) {
                errCvv.textContent = (rawCvv.length > 0 && rawCvv.length < 3) ? "Enter 3 or 4 security digits." : "";
            }
        }

        function clearPreviewMemory() {
            if (inputNumber) inputNumber.value = "";
            if (inputHolder) inputHolder.value = "";
            if (inputExpiry) inputExpiry.value = "";
            if (inputCvv) inputCvv.value = "";
            if (cardScene) cardScene.classList.remove("is-flipped");
            updateCardVisual();
        }

        function syncChannelState() {
            var checked = document.querySelector('input[name="co-payment-method"]:checked');
            var val = checked ? checked.value : "whatsapp_inquiry";
            var showCard = val === "razorpay_pending";

            panel.hidden = !showCard;
            if (!showCard) {
                clearPreviewMemory();
            }

            if (placeOrderBtn) {
                if (showCard && !isConfigured) {
                    placeOrderBtn.disabled = true;
                    placeOrderBtn.textContent = "GATEWAY NOT CONFIGURED — CHOOSE STUDIO CHANNEL";
                } else {
                    placeOrderBtn.disabled = false;
                    placeOrderBtn.textContent = "PLACE ORDER & GENERATE RECEIPT ↗";
                }
            }

            if (statusMsg) {
                if (!isConfigured) {
                    statusMsg.textContent = "Security Notice: Online card payment gateway is not configured yet. This interactive card form is a visual demonstration only — card numbers and CVV are never stored or submitted. Select Studio WhatsApp or Direct Email Confirmation to place your order.";
                } else {
                    statusMsg.textContent = "Razorpay hosted checkout is active. Card entry is tokenised securely by Razorpay when you confirm your order.";
                }
            }
        }

        [inputNumber, inputHolder, inputExpiry, inputCvv].forEach(function (inp) {
            if (!inp) return;
            inp.addEventListener("input", updateCardVisual);
        });

        if (inputCvv && cardScene) {
            inputCvv.addEventListener("focus", function () {
                cardScene.classList.add("is-flipped");
            });
            inputCvv.addEventListener("blur", function () {
                cardScene.classList.remove("is-flipped");
            });
        }

        if (clearBtn) {
            clearBtn.addEventListener("click", clearPreviewMemory);
        }

        radioGroup.forEach(function (radio) {
            radio.addEventListener("change", syncChannelState);
        });

        window.addEventListener("pagehide", clearPreviewMemory);
        updateCardVisual();
        syncChannelState();
    }

    /* ==========================================================
       5. SLIDE TABS (Smooth Sliding Indicator Pill)
    ========================================================== */
    function initSlideTabs() {
        var containers = document.querySelectorAll("[data-slide-tabs]");
        if (!containers.length) return;

        containers.forEach(function (container) {
            var indicator = container.querySelector(".slide-tabs-indicator");
            if (!indicator) {
                indicator = document.createElement("span");
                indicator.className = "slide-tabs-indicator";
                indicator.setAttribute("aria-hidden", "true");
                container.insertBefore(indicator, container.firstChild);
            }

            function getTabs() {
                return Array.prototype.slice.call(
                    container.querySelectorAll('[role="tab"], .filter-btn, .collection-row')
                );
            }

            function getActiveTab() {
                var tabs = getTabs();
                for (var i = 0; i < tabs.length; i++) {
                    if (tabs[i].classList.contains("is-active") || tabs[i].getAttribute("aria-selected") === "true" || tabs[i].getAttribute("aria-pressed") === "true") {
                        return tabs[i];
                    }
                }
                return tabs[0] || null;
            }

            function positionIndicator(targetTab) {
                if (!targetTab) {
                    indicator.style.opacity = "0";
                    return;
                }
                var cRect = container.getBoundingClientRect();
                var tRect = targetTab.getBoundingClientRect();
                if (!tRect.width || !tRect.height) return;

                var left = (tRect.left - cRect.left) + container.scrollLeft;
                var top = (tRect.top - cRect.top) + container.scrollTop;

                indicator.style.width = tRect.width + "px";
                indicator.style.height = tRect.height + "px";
                indicator.style.transform = "translate3d(" + left + "px, " + top + "px, 0)";
                indicator.style.opacity = "1";
            }

            function syncToActive() {
                positionIndicator(getActiveTab());
            }

            container.addEventListener("mouseover", function (event) {
                if (!(event.target instanceof Element)) return;
                var tab = event.target.closest('[role="tab"], .filter-btn, .collection-row');
                if (tab && container.contains(tab)) {
                    positionIndicator(tab);
                }
            });

            container.addEventListener("mouseleave", function () {
                syncToActive();
            });

            container.addEventListener("focusin", function (event) {
                if (!(event.target instanceof Element)) return;
                var tab = event.target.closest('[role="tab"], .filter-btn, .collection-row');
                if (tab && container.contains(tab)) {
                    positionIndicator(tab);
                }
            });

            container.addEventListener("click", function () {
                requestAnimationFrame(syncToActive);
            });

            container.addEventListener("keydown", function (event) {
                var tabs = getTabs();
                if (!tabs.length) return;
                var idx = tabs.indexOf(document.activeElement);
                if (idx === -1) return;

                if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                    event.preventDefault();
                    var next = tabs[(idx + 1) % tabs.length];
                    next.focus();
                    next.click();
                } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                    event.preventDefault();
                    var prev = tabs[(idx - 1 + tabs.length) % tabs.length];
                    prev.focus();
                    prev.click();
                }
            });

            if ("MutationObserver" in window) {
                var mo = new MutationObserver(function () {
                    requestAnimationFrame(syncToActive);
                });
                mo.observe(container, {
                    attributes: true,
                    subtree: true,
                    attributeFilter: ["class", "aria-selected", "aria-pressed"]
                });
            }

            if ("ResizeObserver" in window) {
                var ro = new ResizeObserver(syncToActive);
                ro.observe(container);
            } else {
                window.addEventListener("resize", syncToActive, { passive: true });
            }

            // Initial paint after fonts/layout settle
            requestAnimationFrame(syncToActive);
            setTimeout(syncToActive, 180);
        });
    }

    /* ==========================================================
       6 & 7. COHESIVE MOTION + BEAM WORDMARK FOOTER
    ========================================================== */
    function initSignatureFooter() {
        var footers = document.querySelectorAll(".site-footer--signature");
        if (!footers.length) return;

        footers.forEach(function (footer) {
            if (prefersReducedMotion()) {
                footer.classList.add("is-revealed");
                return;
            }

            if ("IntersectionObserver" in window) {
                var io = new IntersectionObserver(function (entries) {
                    entries.forEach(function (entry) {
                        if (entry.isIntersecting) {
                            footer.classList.add("is-revealed");
                        }
                    });
                }, { threshold: 0.08 });
                io.observe(footer);
            } else {
                footer.classList.add("is-revealed");
            }

            // Pointer-tracking ambient light beam
            footer.addEventListener("pointermove", function (event) {
                var rect = footer.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                var px = clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100);
                var py = clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100);
                footer.style.setProperty("--beam-x", px.toFixed(2) + "%");
                footer.style.setProperty("--beam-y", py.toFixed(2) + "%");
            }, { passive: true });
        });
    }

    /* ==========================================================
       8. CONTAINER SCROLL ANIMATION (3D Editorial Perspective)
    ========================================================== */
    function initContainerScrollAnimation() {
        var sections = document.querySelectorAll("[data-scroll-container-anim]");
        if (!sections.length) return;

        sections.forEach(function (section) {
            var header = section.querySelector("[data-scroll-container-header]");
            var card = section.querySelector("[data-scroll-container-card]");
            if (!card) return;

            if (prefersReducedMotion()) {
                card.style.transform = "none";
                if (header) header.style.transform = "none";
                return;
            }

            var active = false;
            var rafPending = false;

            function update() {
                rafPending = false;
                var rect = section.getBoundingClientRect();
                var vh = window.innerHeight || 800;

                // Progress 0 as section enters viewport -> 1 when top reaches center-top
                var start = vh * 0.92;
                var end = vh * 0.14;
                var raw = (start - rect.top) / Math.max(1, start - end);
                var progress = clamp(raw, 0, 1);

                // Smooth ease-out curve
                var eased = 1 - Math.pow(1 - progress, 2.2);
                var isMobile = window.innerWidth < 768;
                var maxTilt = isMobile ? 9 : 17;
                var rotateX = (1 - eased) * maxTilt;
                var scale = (isMobile ? 0.96 : 0.94) + eased * (isMobile ? 0.04 : 0.06);
                var cardY = (1 - eased) * (isMobile ? 16 : 34);
                var headerY = (1 - eased) * (isMobile ? 18 : 40);

                card.style.transform =
                    "perspective(1200px) rotateX(" + rotateX.toFixed(2) + "deg) translateY(" + cardY.toFixed(2) + "px) scale(" + scale.toFixed(4) + ")";

                if (header) {
                    header.style.transform = "translate3d(0, " + (-headerY * 0.45).toFixed(2) + "px, 0)";
                }
            }

            function schedule() {
                if (!active || rafPending) return;
                rafPending = true;
                requestAnimationFrame(update);
            }

            if ("IntersectionObserver" in window) {
                var io = new IntersectionObserver(function (entries) {
                    entries.forEach(function (entry) {
                        active = entry.isIntersecting;
                        if (active) schedule();
                    });
                }, { rootMargin: "120px 0px" });
                io.observe(section);
            } else {
                active = true;
            }

            window.addEventListener("scroll", schedule, { passive: true });
            window.addEventListener("resize", schedule, { passive: true });
            update();
        });
    }

    /* ==========================================================
       9. COLLAPSIBLE SIDEBAR DASHBOARD (account.html)
    ========================================================== */
    function initCollapsibleDashboardSidebar() {
        var dashboard = document.getElementById("account-dashboard");
        if (!dashboard) return;

        var layout = document.getElementById("acct-layout");
        var sidebar = document.getElementById("acct-sidebar");
        var collapseBtn = document.getElementById("acct-sidebar-toggle");
        var mobileToggle = document.getElementById("acct-mobile-nav-toggle");
        var mobileClose = document.getElementById("acct-mobile-nav-close");
        var mobileBackdrop = document.getElementById("acct-sidebar-backdrop");
        var themeToggle = document.getElementById("acct-surface-toggle");
        var activeCrumb = document.getElementById("acct-active-crumb");

        var COLLAPSE_KEY = "aestylia-acct-sidebar-collapsed";
        var SURFACE_KEY = "aestylia-acct-surface";

        function setCollapsed(collapsed) {
            if (!layout || !sidebar) return;
            layout.classList.toggle("is-sidebar-collapsed", collapsed);
            sidebar.classList.toggle("is-collapsed", collapsed);
            if (collapseBtn) {
                collapseBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
                collapseBtn.setAttribute("aria-label", collapsed ? "Expand dashboard sidebar" : "Collapse dashboard sidebar");
            }
            try {
                localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
            } catch (e) {}
        }

        function setSurface(mode) {
            var isDark = mode === "obsidian";
            dashboard.classList.toggle("acct-theme-obsidian", isDark);
            if (themeToggle) {
                themeToggle.setAttribute("aria-pressed", isDark ? "true" : "false");
                var label = themeToggle.querySelector("[data-surface-label]");
                if (label) label.textContent = isDark ? "ATELIER LIGHT" : "OBSIDIAN STUDIO";
            }
            try {
                localStorage.setItem(SURFACE_KEY, isDark ? "obsidian" : "atelier");
            } catch (e) {}
        }

        function setMobileSidebarOpen(open) {
            if (!sidebar || !mobileBackdrop) return;
            sidebar.classList.toggle("is-mobile-open", open);
            mobileBackdrop.classList.toggle("is-open", open);
            if (mobileToggle) mobileToggle.setAttribute("aria-expanded", open ? "true" : "false");
        }

        try {
            if (localStorage.getItem(COLLAPSE_KEY) === "1" && window.innerWidth >= 960) {
                setCollapsed(true);
            }
            if (localStorage.getItem(SURFACE_KEY) === "obsidian") {
                setSurface("obsidian");
            }
        } catch (e) {}

        if (collapseBtn) {
            collapseBtn.addEventListener("click", function () {
                var currently = sidebar && sidebar.classList.contains("is-collapsed");
                setCollapsed(!currently);
            });
        }

        if (themeToggle) {
            themeToggle.addEventListener("click", function () {
                var isDark = dashboard.classList.contains("acct-theme-obsidian");
                setSurface(isDark ? "atelier" : "obsidian");
            });
        }

        if (mobileToggle) {
            mobileToggle.addEventListener("click", function () {
                setMobileSidebarOpen(true);
            });
        }

        if (mobileClose) {
            mobileClose.addEventListener("click", function () {
                setMobileSidebarOpen(false);
            });
        }

        if (mobileBackdrop) {
            mobileBackdrop.addEventListener("click", function () {
                setMobileSidebarOpen(false);
            });
        }

        // Sync active breadcrumb + auto-close mobile drawer on tab switch
        if (sidebar) {
            sidebar.addEventListener("click", function (event) {
                if (!(event.target instanceof Element)) return;
                var tabBtn = event.target.closest("[data-acct-tab]");
                if (tabBtn) {
                    var labelEl = tabBtn.querySelector(".acct-nav-label");
                    if (activeCrumb && labelEl) activeCrumb.textContent = labelEl.textContent.trim();
                    if (window.innerWidth < 960) setMobileSidebarOpen(false);
                }
            });
        }

        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && sidebar && sidebar.classList.contains("is-mobile-open")) {
                setMobileSidebarOpen(false);
            }
        });

        // Populate real Style Studio preference inside Account Settings panel if available
        var studioSummaryEl = document.getElementById("settings-style-summary");
        if (studioSummaryEl) {
            try {
                var rawStyle = JSON.parse(localStorage.getItem("aestylia-style-profile") || "null");
                if (rawStyle && rawStyle.silhouette) {
                    studioSummaryEl.textContent =
                        "Saved Profile: " + String(rawStyle.silhouette).toUpperCase() +
                        (rawStyle.aesthetic ? " · " + String(rawStyle.aesthetic).toUpperCase() : "") +
                        (rawStyle.palette ? " · " + String(rawStyle.palette).toUpperCase() : "");
                }
            } catch (e) {}
        }
    }

    document.addEventListener("DOMContentLoaded", function () {
        initAnimatedShaderHero();
        initProductRailGallery();
        initCheckoutCardPreview();
        initSlideTabs();
        initSignatureFooter();
        initContainerScrollAnimation();
        initCollapsibleDashboardSidebar();
    });
})();
