/* ==========================================================================
   Portfolio interactions — vanilla JS (no jQuery needed)
   Kept from before: menu toggle, smooth anchor scrolling, back-to-top, AOS.
   Added: preloader, smooth scroll (Lenis), custom cursor, magnetic buttons,
   tilt, card spotlight, stacked project cards, timeline progress, counters,
   lightbox, in-view video playback, copy-email toast, local clock.
   ========================================================================== */
(function () {
    'use strict';

    var root = document.documentElement;
    var $ = function (s, c) { return (c || document).querySelector(s); };
    var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
    var lerp = function (a, b, t) { return a + (b - a) * t; };

    /* ---------- Smooth scroll ---------- */
    var lenis = null;
    if (!reduceMotion && typeof window.Lenis === 'function') {
        lenis = new window.Lenis({
            duration: 1.15,
            easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
            smoothWheel: true
        });
        var lenisRaf = function (time) { lenis.raf(time); requestAnimationFrame(lenisRaf); };
        requestAnimationFrame(lenisRaf);
    }

    function scrollToTarget(target) {
        if (lenis) {
            lenis.scrollTo(target, { offset: 0, duration: 1.6 });
            return;
        }
        var behavior = reduceMotion ? 'auto' : 'smooth';
        if (typeof target === 'number') window.scrollTo({ top: target, behavior: behavior });
        else target.scrollIntoView({ behavior: behavior, block: 'start' });
    }

    /* ---------- Preloader ---------- */
    var preloader = $('.preloader');
    function finishLoading() {
        root.classList.add('is-loaded');
        if (preloader) setTimeout(function () { preloader.remove(); }, 1400);
        if (window.AOS) setTimeout(function () { window.AOS.refresh(); }, 300);
    }
    if (preloader && !reduceMotion) {
        var num = $('.preloader__num', preloader);
        var start = performance.now();
        var duration = 1300;
        var ready = false;
        var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
        Promise.race([fontsReady, new Promise(function (r) { setTimeout(r, 2500); })]).then(function () { ready = true; });
        var tick = function (now) {
            var p = clamp((now - start) / duration, 0, 1);
            if (!ready) p = Math.min(p, 0.9);
            var eased = 1 - Math.pow(1 - p, 2);
            var val = Math.floor(eased * 100);
            preloader.style.setProperty('--p', val);
            if (num) num.textContent = val;
            if (p < 1) requestAnimationFrame(tick);
            else setTimeout(finishLoading, 220);
        };
        requestAnimationFrame(tick);
    } else {
        finishLoading();
    }

    /* ---------- Menu ---------- */
    var toggler = $('.menu-toggler');
    var nav = $('.top-nav');
    var isMenuOpen = function () { return !!nav && nav.classList.contains('open'); };

    function setMenu(open) {
        if (!toggler || !nav) return;
        toggler.classList.toggle('open', open);
        nav.classList.toggle('open', open);
        toggler.setAttribute('aria-expanded', String(open));
        toggler.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
        root.classList.toggle('menu-open', open);
        if (lenis) { if (open) lenis.stop(); else lenis.start(); }
        if (open && topbar) topbar.classList.remove('is-hidden');
    }

    if (toggler) toggler.addEventListener('click', function () { setMenu(!isMenuOpen()); });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && isMenuOpen()) {
            setMenu(false);
            toggler.focus();
        }
    });

    /* ---------- Anchor links (smooth) ---------- */
    $$('a[href^="#"]').forEach(function (a) {
        a.addEventListener('click', function (e) {
            var id = a.getAttribute('href');
            if (!id || id === '#') return;
            var target = document.getElementById(id.slice(1));
            if (!target) return;
            e.preventDefault();
            var wasOpen = isMenuOpen();
            if (wasOpen) setMenu(false);
            setTimeout(function () {
                scrollToTarget(target);
                if (id === '#main') target.focus({ preventScroll: true });
            }, wasOpen ? 380 : 0);
        });
    });

    /* ---------- Back to top ---------- */
    var up = $('#up');
    if (up) up.addEventListener('click', function () { scrollToTarget(0); });

    /* ---------- AOS (scroll reveal) ---------- */
    if (window.AOS) {
        window.AOS.init({
            once: true,
            duration: 900,
            easing: 'ease-out-cubic',
            offset: 60,
            disable: reduceMotion
        });
        window.addEventListener('load', function () { window.AOS.refresh(); });
    }

    /* ---------- Scroll-driven effects ---------- */
    var progressBar = $('.scroll-progress');
    var topbar = $('.topbar');
    var upRing = $('.up__ring circle');
    var timeline = $('.timeline');
    var tlFill = $('.timeline__line span');
    var tlItems = $$('.timeline .date');
    var parallaxEls = reduceMotion ? [] : $$('[data-speed]');
    var stackItems = $$('.portfolio-item');
    var stackCards = stackItems.map(function (it) { return $('.project-card', it); });
    var stickyTops = [];
    var stackOn = false;
    var parallaxBase = [];
    var lastY = window.scrollY;
    var ticking = false;

    function docTop(el) {
        var y = 0;
        while (el) { y += el.offsetTop; el = el.offsetParent; }
        return y;
    }

    function measure() {
        var vh = window.innerHeight;
        // stacked project cards — only when CSS made them sticky and they fit
        stackOn = false;
        stackItems.forEach(function (it, i) {
            it.classList.remove('no-stick');
            var cs = getComputedStyle(it);
            var top = parseFloat(cs.top) || 0;
            stickyTops[i] = top;
            if (cs.position === 'sticky') {
                if (it.offsetHeight + top > vh - 16) it.classList.add('no-stick');
                else stackOn = true;
            }
        });
        if (!stackOn) stackCards.forEach(function (c) { if (c) { c.style.removeProperty('--s'); c.style.removeProperty('--cover'); } });
        parallaxBase = parallaxEls.map(function (el) { return docTop(el) + el.offsetHeight / 2; });
    }

    function onScroll() {
        ticking = false;
        var y = window.scrollY;
        var vh = window.innerHeight;
        var max = document.documentElement.scrollHeight - vh;
        var p = max > 0 ? clamp(y / max, 0, 1) : 0;

        if (progressBar) progressBar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
        if (upRing) upRing.style.strokeDashoffset = String(100 - p * 100);
        if (up) up.classList.toggle('is-visible', y > vh * 0.8);

        if (topbar) {
            topbar.classList.toggle('is-scrolled', y > 40);
            if (!isMenuOpen()) {
                if (y > lastY + 6 && y > vh * 0.7) topbar.classList.add('is-hidden');
                else if (y < lastY - 6 || y < vh * 0.7) topbar.classList.remove('is-hidden');
            }
        }
        lastY = y;

        // timeline progress + active nodes
        if (timeline && tlFill) {
            var r = timeline.getBoundingClientRect();
            var line = vh * 0.62;
            tlFill.style.transform = 'scaleY(' + clamp((line - r.top) / r.height, 0, 1).toFixed(4) + ')';
            tlItems.forEach(function (li) {
                li.classList.toggle('is-active', li.getBoundingClientRect().top + 44 < line);
            });
        }

        // gentle parallax on decorative shapes
        parallaxEls.forEach(function (el, i) {
            var speed = parseFloat(el.getAttribute('data-speed')) || 0;
            var offset = (parallaxBase[i] - (y + vh / 2)) * speed;
            el.style.translate = '0 ' + clamp(-offset, -220, 220).toFixed(1) + 'px';
        });

        // stacked project cards: scale + dim the ones being covered
        if (stackOn) {
            for (var i = 0; i < stackItems.length; i++) {
                var depth = 0;
                for (var j = i + 1; j < stackItems.length; j++) {
                    var rt = stackItems[j].getBoundingClientRect().top;
                    if (rt > vh) break;
                    depth += clamp(1 - (rt - stickyTops[j]) / (vh * 0.8), 0, 1);
                }
                var card = stackCards[i];
                if (!card) continue;
                card.style.setProperty('--s', (1 - Math.min(depth, 4) * 0.035).toFixed(4));
                card.style.setProperty('--cover', (Math.min(depth, 3) * 0.2).toFixed(3));
            }
        }
    }

    function requestScroll() {
        if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
    }

    measure();
    onScroll();
    window.addEventListener('scroll', requestScroll, { passive: true });
    window.addEventListener('resize', function () { measure(); requestScroll(); });
    window.addEventListener('load', function () { measure(); requestScroll(); });

    /* ---------- Hero: mouse parallax on shapes ---------- */
    var hero = $('header');
    var depthEls = $$('[data-depth]');
    if (hero && finePointer && !reduceMotion && depthEls.length) {
        var tx = 0, ty = 0, cx = 0, cy = 0, heroRaf = null;
        var heroLoop = function () {
            cx = lerp(cx, tx, 0.07);
            cy = lerp(cy, ty, 0.07);
            depthEls.forEach(function (el) {
                var d = parseFloat(el.getAttribute('data-depth')) || 0;
                el.style.translate = (cx * d * 50).toFixed(2) + 'px ' + (cy * d * 50).toFixed(2) + 'px';
            });
            if (Math.abs(cx - tx) > 0.0005 || Math.abs(cy - ty) > 0.0005) heroRaf = requestAnimationFrame(heroLoop);
            else heroRaf = null;
        };
        hero.addEventListener('mousemove', function (e) {
            tx = e.clientX / window.innerWidth - 0.5;
            ty = e.clientY / window.innerHeight - 0.5;
            if (!heroRaf) heroRaf = requestAnimationFrame(heroLoop);
        });
    }

    /* ---------- Custom cursor ---------- */
    var cursorEnabled = finePointer && !reduceMotion;
    if (cursorEnabled) {
        root.classList.add('has-cursor');
        var cursor = $('.cursor');
        var dot = $('.cursor__dot');
        var ring = $('.cursor__ring');
        var label = $('.cursor__label');
        var mx = -100, my = -100, rx = -100, ry = -100;
        var hoverSel = 'a, button, [data-cursor], .chips li, video, .menu-toggler';

        window.addEventListener('mousemove', function (e) {
            mx = e.clientX; my = e.clientY;
            dot.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0)';
            cursor.classList.remove('is-hidden');
        }, { passive: true });
        document.addEventListener('mouseleave', function () { cursor.classList.add('is-hidden'); });

        var cursorLoop = function () {
            rx = lerp(rx, mx, 0.2);
            ry = lerp(ry, my, 0.2);
            ring.style.transform = 'translate3d(' + rx.toFixed(2) + 'px,' + ry.toFixed(2) + 'px,0)';
            requestAnimationFrame(cursorLoop);
        };
        cursorLoop();

        document.addEventListener('mouseover', function (e) {
            var t = e.target.closest(hoverSel);
            if (!t) return;
            var labelled = t.closest('[data-cursor]');
            if (labelled) {
                label.textContent = labelled.getAttribute('data-cursor');
                cursor.classList.add('has-label');
                cursor.classList.remove('is-hover');
            } else {
                cursor.classList.add('is-hover');
            }
        });
        document.addEventListener('mouseout', function (e) {
            var t = e.target.closest(hoverSel);
            if (!t || (e.relatedTarget && t.contains(e.relatedTarget))) return;
            cursor.classList.remove('is-hover', 'has-label');
        });
    }

    /* ---------- Magnetic buttons, tilt, spotlight ---------- */
    if (finePointer && !reduceMotion) {
        $$('.magnetic').forEach(function (el) {
            var strength = el.classList.contains('icon-link') ? 0.4 : 0.22;
            el.addEventListener('mousemove', function (e) {
                var r = el.getBoundingClientRect();
                var x = e.clientX - (r.left + r.width / 2);
                var y = e.clientY - (r.top + r.height / 2);
                el.style.transform = 'translate(' + (x * strength).toFixed(1) + 'px,' + (y * strength).toFixed(1) + 'px)';
            });
            el.addEventListener('mouseleave', function () { el.style.transform = ''; });
        });

        $$('.tilt').forEach(function (el) {
            el.addEventListener('mousemove', function (e) {
                var r = el.getBoundingClientRect();
                var px = (e.clientX - r.left) / r.width - 0.5;
                var py = (e.clientY - r.top) / r.height - 0.5;
                el.style.setProperty('--ry', (px * 7).toFixed(2) + 'deg');
                el.style.setProperty('--rx', (-py * 7).toFixed(2) + 'deg');
                el.style.setProperty('--gx', ((px + 0.5) * 100).toFixed(1) + '%');
                el.style.setProperty('--gy', ((py + 0.5) * 100).toFixed(1) + '%');
            });
            el.addEventListener('mouseleave', function () {
                el.style.setProperty('--rx', '0deg');
                el.style.setProperty('--ry', '0deg');
            });
        });
    }

    if (finePointer) {
        $$('.spot').forEach(function (el) {
            el.addEventListener('mousemove', function (e) {
                var r = el.getBoundingClientRect();
                el.style.setProperty('--mx', (e.clientX - r.left).toFixed(0) + 'px');
                el.style.setProperty('--my', (e.clientY - r.top).toFixed(0) + 'px');
            });
        });
    }

    /* ---------- Role rotator ---------- */
    var words = $$('.rotator__word');
    if (words.length > 1 && !reduceMotion) {
        var wi = 0;
        setInterval(function () {
            var cur = words[wi];
            cur.classList.remove('is-active');
            cur.classList.add('is-leaving');
            setTimeout(function () { cur.classList.remove('is-leaving'); }, 750);
            wi = (wi + 1) % words.length;
            words[wi].classList.add('is-active');
        }, 2400);
    }

    /* ---------- In-view observers: counters, CGPA ring, active nav, videos ---------- */
    if ('IntersectionObserver' in window) {
        var animateCount = function (el) {
            var target = parseFloat(el.getAttribute('data-count'));
            var dec = parseInt(el.getAttribute('data-decimals') || '0', 10);
            var t0 = performance.now();
            var dur = 1700;
            var step = function (now) {
                var p = clamp((now - t0) / dur, 0, 1);
                var e = 1 - Math.pow(1 - p, 4);
                el.textContent = (target * e).toFixed(dec);
                if (p < 1) requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        };
        var counters = $$('[data-count]');
        if (!reduceMotion) {
            counters.forEach(function (el) { el.textContent = (0).toFixed(parseInt(el.getAttribute('data-decimals') || '0', 10)); });
            var cio = new IntersectionObserver(function (entries) {
                entries.forEach(function (en) {
                    if (!en.isIntersecting) return;
                    cio.unobserve(en.target);
                    animateCount(en.target);
                });
            }, { threshold: 0.6 });
            counters.forEach(function (el) { cio.observe(el); });
        }

        var rio = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                if (!en.isIntersecting) return;
                en.target.classList.add('is-in');
                rio.unobserve(en.target);
            });
        }, { threshold: 0.5 });
        $$('.edu-card__ring').forEach(function (el) { rio.observe(el); });

        var navLinks = $$('.top-nav .nav-link');
        var sio = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                if (!en.isIntersecting) return;
                navLinks.forEach(function (l) {
                    l.classList.toggle('is-active', l.getAttribute('href') === '#' + en.target.id);
                });
            });
        }, { rootMargin: '-45% 0px -50% 0px' });
        navLinks.forEach(function (l) {
            var s = document.getElementById(l.getAttribute('href').slice(1));
            if (s) sio.observe(s);
        });

        var vio = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                var v = en.target;
                if (en.isIntersecting && !reduceMotion) {
                    var pr = v.play();
                    if (pr && pr.catch) pr.catch(function () { });
                } else if (!en.isIntersecting) {
                    v.pause();
                }
            });
        }, { threshold: 0.35 });
        $$('.video-item video').forEach(function (v) { vio.observe(v); });
    } else {
        $$('.edu-card__ring').forEach(function (el) { el.classList.add('is-in'); });
    }

    /* ---------- Lightbox for UI/UX shots ---------- */
    var lb = $('.lightbox');
    var shots = $$('.ui-ux-item');
    if (lb && shots.length && typeof lb.showModal === 'function') {
        var lbImg = $('.lightbox__img', lb);
        var lbCap = $('.lightbox__caption', lb);
        var current = 0;
        var show = function (i) {
            current = (i + shots.length) % shots.length;
            var item = shots[current];
            var source = $('source', item);
            var img = $('img', item);
            lbImg.src = (source && source.getAttribute('srcset')) || img.currentSrc || img.src;
            lbImg.alt = img.alt;
            lbCap.textContent = img.alt + '  —  ' + (current + 1) + ' / ' + shots.length;
            lbImg.style.animation = 'none';
            void lbImg.offsetWidth;
            lbImg.style.animation = '';
        };
        var openLb = function (i) {
            show(i);
            lb.showModal();
            if (lenis) lenis.stop();
            root.classList.remove('has-cursor');
        };
        var closeLb = function () { lb.close(); };
        lb.addEventListener('close', function () {
            if (lenis) lenis.start();
            if (cursorEnabled) root.classList.add('has-cursor');
            shots[current].focus({ preventScroll: true });
        });
        shots.forEach(function (btn, i) { btn.addEventListener('click', function () { openLb(i); }); });
        $('.lightbox__close', lb).addEventListener('click', closeLb);
        $('.lightbox__nav--prev', lb).addEventListener('click', function () { show(current - 1); });
        $('.lightbox__nav--next', lb).addEventListener('click', function () { show(current + 1); });
        lb.addEventListener('click', function (e) {
            if (e.target === lb || e.target.classList.contains('lightbox__figure')) closeLb();
        });
        lb.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowLeft') show(current - 1);
            if (e.key === 'ArrowRight') show(current + 1);
        });
    }

    /* ---------- Copy email + toast ---------- */
    var toast = $('.toast');
    var toastTimer = null;
    function showToast(msg) {
        if (!toast) return;
        toast.textContent = msg;
        toast.classList.add('is-visible');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { toast.classList.remove('is-visible'); }, 2200);
    }
    $$('[data-copy]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var text = btn.getAttribute('data-copy');
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(function () {
                    showToast('Email copied to clipboard ✓');
                }, function () { window.location.href = 'mailto:' + text; });
            } else {
                window.location.href = 'mailto:' + text;
            }
        });
    });

    /* ---------- Local time + year ---------- */
    var timeEls = $$('.local-time');
    try {
        var fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
        var tickClock = function () {
            var t = fmt.format(new Date());
            timeEls.forEach(function (el) { el.textContent = t; });
        };
        tickClock();
        setInterval(tickClock, 15000);
    } catch (err) { /* very old browsers: keep placeholder */ }
    $$('.year').forEach(function (el) { el.textContent = new Date().getFullYear(); });
})();
