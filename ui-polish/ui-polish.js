/* ==========================================================================
   Nexus — Плавные перетаскиваемые переключатели (#dirSeg и #topNav)
   и анимация открытия панели информации о контакте (#contactPanel).
   Изолированный модуль в ui-polish/, не изменяет js/* и css/*.
   ========================================================================== */
(function () {
  'use strict';
  var N = window.Nexus;
  if (!N) return;

  /* ---------- Универсальный перетаскиваемый бегунок для сегмент-панелей ---------- */
  function closestBtn(btns, centerX) {
    var best = btns[0];
    var bestDist = Infinity;
    for (var i = 0; i < btns.length; i++) {
      var d = Math.abs(btns[i].center - centerX);
      if (d < bestDist) {
        bestDist = d;
        best = btns[i];
      }
    }
    return best;
  }

  function interpolateWidth(btns, centerX) {
    if (centerX <= btns[0].center) return btns[0].width;
    var last = btns[btns.length - 1];
    if (centerX >= last.center) return last.width;
    for (var i = 0; i < btns.length - 1; i++) {
      var a = btns[i];
      var b = btns[i + 1];
      if (centerX >= a.center && centerX <= b.center) {
        var span = Math.max(1, b.center - a.center);
        var t = (centerX - a.center) / span;
        return a.width + (b.width - a.width) * t;
      }
    }
    return btns[0].width;
  }

  function bindDraggableSeg(seg, cfg) {
    if (!seg || seg._upBound) return;
    seg._upBound = true;

    var pill = document.createElement('span');
    pill.className = 'up-seg-pill';
    pill.setAttribute('aria-hidden', 'true');

    var state = { left: 0, width: 0, top: 3, height: 0, value: null, ready: false };
    var observer = null;
    var isSyncing = false;
    var suppressClick = false;
    var suppressTimer = null;
    var drag = null;

    function measure() {
      var nodes = seg.querySelectorAll(cfg.itemSel);
      var list = [];
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        var left = el.offsetLeft;
        var width = el.offsetWidth;
        list.push({
          el: el,
          value: el.dataset[cfg.dataKey],
          left: left,
          width: width,
          top: el.offsetTop,
          height: el.offsetHeight,
          center: left + width / 2,
          active: cfg.isActive(el)
        });
      }
      return list;
    }

    function setPill(left, width, top, height, instant) {
      if (instant) pill.classList.add('is-instant');
      else pill.classList.remove('is-instant');
      pill.style.width = width + 'px';
      pill.style.transform = 'translateX(' + left + 'px)';
      if (typeof top === 'number' && height > 0) {
        pill.style.top = top + 'px';
        pill.style.height = height + 'px';
      }
      state.left = left;
      state.width = width;
      if (typeof top === 'number' && height > 0) {
        state.top = top;
        state.height = height;
      }
      state.ready = width > 0;
    }

    function sync(animateFromPrev) {
      if (!seg || seg.hidden || isSyncing) return;
      isSyncing = true;
      try {
        var btns = measure();
        if (btns.length < 2) {
          if (pill.parentNode === seg) seg.removeChild(pill);
          if (observer) observer.takeRecords();
          return;
        }

        var active = btns[0];
        for (var i = 0; i < btns.length; i++) {
          if (btns[i].active) { active = btns[i]; break; }
        }

        var prevLeft = state.left;
        var prevWidth = state.width;
        var hadPrev = state.ready && prevWidth > 0;

        if (pill.parentNode !== seg) {
          seg.insertBefore(pill, seg.firstChild);
        }

        if (animateFromPrev && hadPrev && (Math.abs(prevLeft - active.left) > 0.5 || Math.abs(prevWidth - active.width) > 0.5)) {
          setPill(prevLeft, prevWidth, active.top, active.height, true);
          void pill.offsetWidth;
          setPill(active.left, active.width, active.top, active.height, false);
        } else {
          setPill(active.left, active.width, active.top, active.height, true);
        }

        state.value = active.value;
        if (observer) observer.takeRecords();
      } finally {
        isSyncing = false;
      }
    }

    function clearTargets(btns) {
      for (var i = 0; i < btns.length; i++) {
        btns[i].el.classList.remove('is-drag-target');
      }
    }

    // Подавляем клик сразу после перетаскивания
    seg.addEventListener('click', function (e) {
      if (!suppressClick) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      suppressClick = false;
      clearTimeout(suppressTimer);
    }, true);

    seg.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var btns = measure();
      if (btns.length < 2) return;

      var active = btns[0];
      for (var i = 0; i < btns.length; i++) {
        if (btns[i].active) { active = btns[i]; break; }
      }

      var segRect = seg.getBoundingClientRect();
      var localX = e.clientX - segRect.left;
      var curLeft = state.ready ? state.left : active.left;
      var curWidth = state.ready ? state.width : active.width;
      var onActive = localX >= curLeft && localX <= curLeft + curWidth;

      drag = {
        pointerId: e.pointerId,
        downX: e.clientX,
        segRect: segRect,
        btns: btns,
        active: active,
        grabRatio: onActive ? (localX - curLeft) / Math.max(1, curWidth) : 0.5,
        moved: false,
        target: active
      };
    });

    seg.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      var dx = e.clientX - drag.downX;

      if (!drag.moved) {
        if (Math.abs(dx) < 4) return;
        drag.moved = true;
        seg.classList.add('is-dragging');
        if (seg.setPointerCapture) {
          try { seg.setPointerCapture(drag.pointerId); } catch (err) { /* ignore */ }
        }
      }

      var btns = drag.btns;
      var minLeft = btns[0].left;
      var last = btns[btns.length - 1];
      var maxRight = last.left + last.width;

      var localX = e.clientX - drag.segRect.left;
      var estCenter = localX + (0.5 - drag.grabRatio) * (state.width || drag.active.width);
      var w = interpolateWidth(btns, estCenter);
      var clampedLeft = Math.max(minLeft, Math.min(maxRight - w, localX - w * drag.grabRatio));
      var finalCenter = clampedLeft + w / 2;

      setPill(clampedLeft, w, drag.active.top, drag.active.height, false);

      var target = closestBtn(btns, finalCenter);
      drag.target = target;
      clearTargets(btns);
      target.el.classList.add('is-drag-target');
    });

    function finishDrag(e, cancelled) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      var d = drag;
      drag = null;

      if (!d.moved) return;

      seg.classList.remove('is-dragging');
      clearTargets(d.btns);

      if (seg.releasePointerCapture) {
        try { seg.releasePointerCapture(d.pointerId); } catch (err) { /* ignore */ }
      }

      suppressClick = true;
      clearTimeout(suppressTimer);
      suppressTimer = setTimeout(function () { suppressClick = false; }, 120);

      var target = cancelled ? d.active : (d.target || d.active);
      if (target.value !== d.active.value) {
        cfg.onSelect(target.value);
      } else {
        setPill(target.left, target.width, target.top, target.height, false);
        state.value = target.value;
      }
    }

    seg.addEventListener('pointerup', function (e) { finishDrag(e, false); });
    seg.addEventListener('pointercancel', function (e) { finishDrag(e, true); });

    if (window.MutationObserver) {
      observer = new MutationObserver(function () {
        if (isSyncing) return;
        sync(true);
      });
      observer.observe(seg, { childList: true });
    }

    sync(false);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { sync(false); });
    }
    window.addEventListener('resize', function () {
      if (!drag) sync(false);
    });
  }

  function attachTopbarControls() {
    var dirSeg = document.getElementById('dirSeg');
    if (dirSeg) {
      bindDraggableSeg(dirSeg, {
        itemSel: '[data-dir]',
        dataKey: 'dir',
        isActive: function (el) { return el.getAttribute('aria-selected') === 'true'; },
        onSelect: function (val) { if (N.app && N.app.setDirection) N.app.setDirection(val); }
      });
    }

    var topNav = document.getElementById('topNav');
    if (topNav) {
      bindDraggableSeg(topNav, {
        itemSel: '[data-view]',
        dataKey: 'view',
        isActive: function (el) { return el.getAttribute('aria-current') === 'page'; },
        onSelect: function (val) { if (N.app && N.app.setView) N.app.setView(val); }
      });
    }
  }

  /* ---------- Анимация содержимого при открытии панели контакта ---------- */
  function watchContactPanel() {
    var appEl = document.getElementById('app');
    var panelEl = document.getElementById('contactPanel');
    if (!appEl || !panelEl || appEl._upPanelWatched) return;
    appEl._upPanelWatched = true;

    var wasOpen = appEl.classList.contains('panel-open');
    var animTimer = null;

    function triggerEnter() {
      clearTimeout(animTimer);
      panelEl.classList.remove('cp-anim-in');
      void panelEl.offsetWidth;
      panelEl.classList.add('cp-anim-in');
      animTimer = setTimeout(function () {
        panelEl.classList.remove('cp-anim-in');
      }, 720);
    }

    if (window.MutationObserver) {
      var obs = new MutationObserver(function () {
        var isOpen = appEl.classList.contains('panel-open');
        if (isOpen && !wasOpen) {
          triggerEnter();
        } else if (!isOpen && wasOpen) {
          clearTimeout(animTimer);
          panelEl.classList.remove('cp-anim-in');
        }
        wasOpen = isOpen;
      });
      obs.observe(appEl, { attributes: true, attributeFilter: ['class'] });
    }
  }

  /* ---------- Анимированный пузырь «печатает…» (три точки) в ленте чата ---------- */
  function initTypingBubble() {
    if (!N.app || typeof N.app.setTyping !== 'function' || N.app._upTypingPatched) return;
    N.app._upTypingPatched = true;

    var typingObs = null;
    var isSyncingTyping = false;

    function createBubble() {
      var el = document.createElement('div');
      el.className = 'msg msg--in up-typing-msg';
      el.id = 'upTypingBubble';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.setAttribute('aria-label', 'Собеседник печатает');
      el.innerHTML =
        '<div class="bubble up-typing-bubble">' +
          '<div class="up-typing-dots" aria-hidden="true"><i></i><i></i><i></i></div>' +
        '</div>';
      return el;
    }

    function syncTypingBubble(animateHide) {
      if (isSyncingTyping) return;
      isSyncingTyping = true;
      try {
        var inner = document.getElementById('feedInner');
        if (!inner) return;
        var dlg = N.ui && N.ui.chatView && typeof N.ui.chatView.current === 'function'
          ? N.ui.chatView.current()
          : null;
        var active = !!(dlg && N.app.typing && N.app.typing[dlg.id]);
        var existing = inner.querySelector('#upTypingBubble');

        if (active) {
          if (!existing) {
            var feed = document.getElementById('feed');
            var nearBottom = !feed || (feed.scrollHeight - feed.scrollTop - feed.clientHeight < 120);
            inner.appendChild(createBubble());
            if (feed && nearBottom) {
              feed.scrollTo({ top: feed.scrollHeight, behavior: 'smooth' });
            }
          } else if (existing.nextElementSibling) {
            // Всегда держим индикатор печати в самом низу ленты
            existing.classList.remove('is-leaving');
            inner.appendChild(existing);
          }
        } else if (existing) {
          if (animateHide && !existing.classList.contains('is-leaving')) {
            existing.classList.add('is-leaving');
            setTimeout(function () {
              if (existing.parentNode && existing.classList.contains('is-leaving')) {
                existing.parentNode.removeChild(existing);
              }
            }, 160);
          } else if (existing.parentNode) {
            existing.parentNode.removeChild(existing);
          }
        }
        if (typingObs) typingObs.takeRecords();
      } finally {
        isSyncingTyping = false;
      }
    }

    var origSetTyping = N.app.setTyping;
    N.app.setTyping = function (id, on) {
      origSetTyping.apply(N.app, arguments);
      syncTypingBubble(!on);
    };

    var chatViewEl = document.getElementById('chatView');
    if (chatViewEl && window.MutationObserver) {
      typingObs = new MutationObserver(function (mutations) {
        if (isSyncingTyping) return;
        for (var i = 0; i < mutations.length; i++) {
          var t = mutations[i].target;
          if (!t || !t.closest || (!t.closest('#upTypingBubble') && !t.closest('.ast-card'))) {
            syncTypingBubble(false);
            return;
          }
        }
      });
      typingObs.observe(chatViewEl, { childList: true, subtree: true });
    }
  }

  /* ---------- Перенос выбора канала («Куда отправить ответ») в ПКМ кнопки отправки ---------- */
  function initSendViaMenu() {
    if (!N.popover || typeof N.popover.open !== 'function' || N.popover._upViaPatched) return;
    N.popover._upViaPatched = true;

    var origPopoverOpen = N.popover.open;
    var capturingVia = false;
    var capturedVia = null;

    function captureViaOptions() {
      var viaBtn = document.querySelector('#composer .via-btn');
      if (!viaBtn || viaBtn.disabled) return null;
      capturedVia = null;
      capturingVia = true;
      try {
        viaBtn.click();
      } finally {
        capturingVia = false;
      }
      var res = capturedVia;
      capturedVia = null;
      return res;
    }

    N.popover.open = function (anchor, opts) {
      // Перехватываем внутренний вызов openVia(viaBtn), чтобы взять точную разметку и обработчик setVia
      if (capturingVia && opts && opts.label === 'Канал ответа') {
        capturedVia = { html: opts.html || '', onAction: opts.onAction };
        return null;
      }

      var isActMenu = opts && (opts.label === 'Варианты отправки' || opts.label === 'Голосовое или кружок') &&
        anchor && anchor.id === 'actBtn';

      if (!isActMenu) {
        return origPopoverOpen.call(N.popover, anchor, opts);
      }

      var via = captureViaOptions();
      if (!via || !via.html) {
        return origPopoverOpen.call(N.popover, anchor, opts);
      }

      var origOnAction = opts.onAction;
      var mergedOpts = Object.assign({}, opts, {
        html: (opts.html || '') + '<div class="menu-sep"></div>' + via.html,
        onAction: function (action, t, e, handle) {
          if (action === 'pick-via' && via.onAction) {
            return via.onAction(action, t, e, handle);
          }
          if (origOnAction) return origOnAction(action, t, e, handle);
        }
      });

      return origPopoverOpen.call(N.popover, anchor, mergedOpts);
    };
  }

  function init() {
    var topbar = document.getElementById('topbar');
    if (topbar) {
      attachTopbarControls();
      if (window.MutationObserver) {
        var topObs = new MutationObserver(attachTopbarControls);
        topObs.observe(topbar, { childList: true });
      }
    }
    watchContactPanel();
    initTypingBubble();
    initSendViaMenu();
  }

  if (document.getElementById('topbar')) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();
