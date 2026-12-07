(() => {
  "use strict";

  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  const indexViewport = document.getElementById("index-viewport");
  const indexTrack = document.getElementById("index-track");
  const indexList = document.getElementById("index-list");
  const detail = document.getElementById("detail");

  if (!indexViewport || !indexTrack || !indexList || !detail) return;

  const countLabel = document.getElementById("project-count");
  const shortcutMax = document.getElementById("shortcut-max");
  const liveRegion = document.getElementById("live-region");
  const detailWrap = detail.parentElement;

  const panels = Array.from(detail.querySelectorAll(".project"));
  const panelBySlug = new Map(
    panels.map((panel) => [panel.dataset.project, panel]),
  );

  // The authored order is captured once, before the index ever rotates.
  // It defines the fixed project numbers and the 1–N shortcuts.
  const originalOrder = Array.from(indexList.children).map(
    (item) => item.dataset.project,
  );
  const count = originalOrder.length;
  const originalIndex = new Map(
    originalOrder.map((slug, index) => [slug, index]),
  );

  let activeSlug = originalOrder[0];
  let wheelMode = false;
  let isAnimating = false;
  let rollTarget = null;
  let animationTimer = 0;
  let rowHeight = 0;
  let ghostBefore = null;
  let ghostAfter = null;

  const wheelQuery = window.matchMedia(
    "(min-width: 901px) and (min-height: 621px)",
  );
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const pad = (value) => String(value).padStart(2, "0");

  function getIndexItems() {
    return Array.from(indexList.children);
  }

  function getListPosition(slug) {
    return getIndexItems().findIndex((item) => item.dataset.project === slug);
  }

  function numberProjects() {
    originalOrder.forEach((slug, index) => {
      const number = pad(index + 1);
      const label = panelBySlug.get(slug)?.querySelector(".project-num");
      if (label) label.textContent = number;

      document
        .querySelectorAll(`.index-link[data-project="${slug}"] .index-num`)
        .forEach((element) => {
          element.textContent = number;
        });
    });
  }

  function applyActiveStyles() {
    document.querySelectorAll(".index-link").forEach((link) => {
      if (link.dataset.project === activeSlug) {
        link.setAttribute("aria-current", "true");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  function announce() {
    if (!liveRegion) return;
    const number = pad((originalIndex.get(activeSlug) ?? 0) + 1);
    const title =
      panelBySlug
        .get(activeSlug)
        ?.querySelector(".project-title")
        ?.textContent.trim() ?? "";
    liveRegion.textContent = `${number} — ${title}`;
  }

  function updateHash() {
    const url = new URL(window.location.href);
    url.hash = activeSlug;
    history.replaceState(null, "", url.href);
  }

  function updateOverflow() {
    const scrollable = detail.scrollHeight > detail.clientHeight + 1;
    const atBottom =
      detail.scrollTop + detail.clientHeight >= detail.scrollHeight - 2;

    detailWrap.classList.toggle("can-scroll", scrollable);
    detailWrap.classList.toggle("at-bottom", atBottom);
    detail.tabIndex = scrollable ? 0 : -1;

    const activePanel = panelBySlug.get(activeSlug);
    activePanel?.querySelectorAll("[data-scroll-cue]").forEach((cue) => {
      cue.hidden = !scrollable;
    });
  }

  function showPanel({ animate = true, updateUrl = true } = {}) {
    const next = panelBySlug.get(activeSlug);
    if (!next) return;

    const current = panels.find((panel) => !panel.hidden);
    if (current !== next) {
      if (current) current.hidden = true;
      next.hidden = false;
    }

    if (animate) {
      next.classList.remove("is-entering");
      // Force a reflow so the entry animation restarts on every selection.
      void next.offsetWidth;
      next.classList.add("is-entering");
    } else {
      next.classList.remove("is-entering");
    }

    detail.scrollTop = 0;
    if (updateUrl) updateHash();
    announce();
    requestAnimationFrame(updateOverflow);
  }

  function rotateListTo(slug) {
    const items = getIndexItems();
    const position = items.findIndex((item) => item.dataset.project === slug);
    if (position <= 0) return;

    const focused = document.activeElement;
    const focusSlug = focused?.closest?.(".index-link")?.dataset.project;

    items
      .slice(position)
      .concat(items.slice(0, position))
      .forEach((item) => indexList.appendChild(item));

    if (focusSlug) {
      const restored = indexList.querySelector(
        `.index-link[data-project="${focusSlug}"]`,
      );
      if (restored && document.activeElement !== restored) {
        restored.focus({ preventScroll: true });
      }
    }
  }

  function makeGhost() {
    const ghost = indexList.cloneNode(true);
    ghost.removeAttribute("id");
    ghost.classList.add("index-list--ghost");
    ghost.setAttribute("aria-hidden", "true");

    ghost.querySelectorAll("button").forEach((button) => {
      button.tabIndex = -1;
      button.setAttribute("aria-hidden", "true");
    });

    return ghost;
  }

  function removeGhosts() {
    if (ghostBefore) ghostBefore.remove();
    if (ghostAfter) ghostAfter.remove();
    ghostBefore = null;
    ghostAfter = null;
  }

  function buildGhosts() {
    removeGhosts();
    ghostBefore = makeGhost();
    ghostAfter = makeGhost();
    indexTrack.insertBefore(ghostBefore, indexList);
    indexTrack.appendChild(ghostAfter);
  }

  function syncLayout() {
    if (!wheelMode) {
      indexViewport.style.removeProperty("--count");
      indexViewport.style.height = "";
      indexTrack.classList.remove("is-animating");
      indexTrack.style.transform = "";
      updateOverflow();
      return;
    }

    const firstItem = indexList.querySelector(".index-item");
    if (!firstItem) return;

    rowHeight = firstItem.getBoundingClientRect().height;
    indexViewport.style.setProperty("--count", String(count));
    indexViewport.style.height = `${count * rowHeight}px`;
    indexTrack.classList.remove("is-animating");
    indexTrack.style.transform = `translate3d(0, ${-count * rowHeight}px, 0)`;
    updateOverflow();
  }

  function setupMode() {
    const nextWheel = wheelQuery.matches;

    if (nextWheel === wheelMode && (ghostBefore || !nextWheel)) {
      syncLayout();
      return;
    }

    wheelMode = nextWheel;

    if (wheelMode) {
      rotateListTo(activeSlug);
      buildGhosts();
      syncLayout();
    } else {
      removeGhosts();
      syncLayout();
    }
  }

  function finishRoll() {
    if (!isAnimating) return;

    const slug = rollTarget ?? activeSlug;
    isAnimating = false;
    rollTarget = null;

    window.clearTimeout(animationTimer);
    animationTimer = 0;

    rotateListTo(slug);
    buildGhosts();
    applyActiveStyles();
    numberProjects();
    syncLayout();
  }

  function selectProject(slug, { direction = null } = {}) {
    if (isAnimating || !panelBySlug.has(slug)) return;

    if (slug === activeSlug) {
      if (detail.scrollTop > 0) {
        detail.scrollTo({
          top: 0,
          behavior: reduceMotion.matches ? "auto" : "smooth",
        });
      }
      return;
    }

    const position = getListPosition(slug);
    if (position < 0) return;

    activeSlug = slug;
    applyActiveStyles();
    showPanel({ animate: true, updateUrl: true });

    if (!wheelMode || reduceMotion.matches) {
      if (wheelMode) {
        rotateListTo(slug);
        buildGhosts();
      }

      numberProjects();
      syncLayout();

      if (!wheelMode) {
        detail.scrollIntoView({
          behavior: reduceMotion.matches ? "auto" : "smooth",
          block: "start",
        });
      }
      return;
    }

    const base = -count * rowHeight;
    const offset =
      direction === "prev" ? base + rowHeight : base - position * rowHeight;

    isAnimating = true;
    rollTarget = slug;
    indexTrack.classList.add("is-animating");
    indexTrack.style.transform = `translate3d(0, ${offset}px, 0)`;

    animationTimer = window.setTimeout(finishRoll, 560);
  }

  function cycle(step) {
    if (count < 2 || isAnimating) return;

    const items = getIndexItems();
    const current = items.findIndex(
      (item) => item.dataset.project === activeSlug,
    );
    if (current < 0) return;

    const next = (current + step + count) % count;

    selectProject(items[next].dataset.project, {
      direction: step < 0 ? "prev" : "next",
    });
  }

  function selectByNumber(number) {
    const slug = originalOrder[number - 1];
    if (slug) selectProject(slug);
  }

  function isEditable(element) {
    if (!element) return false;
    if (element.isContentEditable) return true;
    return /^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName);
  }

  function focusIsInDetail() {
    return (
      document.activeElement === detail ||
      detail.contains(document.activeElement)
    );
  }

  function scrollDetailWithKey(event) {
    if (!wheelMode) return false;
    if (!focusIsInDetail()) return false;
    if (detail.scrollHeight <= detail.clientHeight) return false;

    const key = event.key;
    const page = detail.clientHeight * 0.8;
    let handled = true;

    if (key === "ArrowDown") {
      detail.scrollBy({ top: 56, behavior: "auto" });
    } else if (key === "ArrowUp") {
      detail.scrollBy({ top: -56, behavior: "auto" });
    } else if (key === "PageDown") {
      detail.scrollBy({ top: page, behavior: "auto" });
    } else if (key === "PageUp") {
      detail.scrollBy({ top: -page, behavior: "auto" });
    } else if (key === "Home") {
      detail.scrollTo({ top: 0, behavior: "auto" });
    } else if (key === "End") {
      detail.scrollTo({ top: detail.scrollHeight, behavior: "auto" });
    } else {
      handled = false;
    }

    if (handled) event.preventDefault();
    return handled;
  }

  function handleKeydown(event) {
    const key = event.key;
    const lower = key.toLowerCase();

    if (lower === "j") {
      event.preventDefault();
      cycle(1);
      return;
    }

    if (lower === "k") {
      event.preventDefault();
      cycle(-1);
      return;
    }

    if (key === "ArrowDown" || key === "ArrowUp") {
      if (!wheelMode) return;
      event.preventDefault();
      cycle(key === "ArrowDown" ? 1 : -1);
      return;
    }

    if (/^[1-9]$/.test(key)) {
      event.preventDefault();
      selectByNumber(Number(key));
    }
  }

  function onKeydown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (isEditable(event.target)) return;
    if (scrollDetailWithKey(event)) return;
    handleKeydown(event);
  }

  function selectFromHash() {
    let hash = "";
    try {
      hash = decodeURIComponent(window.location.hash.replace(/^#/, ""));
    } catch {
      return originalOrder[0];
    }
    return panelBySlug.has(hash) ? hash : originalOrder[0];
  }

  // ---------- Events ----------

  indexList.addEventListener("click", (event) => {
    const button = event.target.closest(".index-link");
    if (!button) return;
    event.preventDefault();
    selectProject(button.dataset.project);
  });

  // ---------- Swipe navigation (mobile) ----------

  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartTime = 0;

  function isInteractive(target) {
    return Boolean(
      target?.closest?.("a, button, input, textarea, select, pre"),
    );
  }

  detail.addEventListener(
    "touchstart",
    (event) => {
      touchStartTime = 0;
      if (wheelMode || event.touches.length !== 1) return;
      if (isInteractive(event.target)) return;

      const touch = event.touches[0];
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      touchStartTime = event.timeStamp;
    },
    { passive: true },
  );

  detail.addEventListener(
    "touchend",
    (event) => {
      if (wheelMode || !touchStartTime) return;
      if (event.touches.length > 0) return;

      const touch = event.changedTouches?.[0];
      if (!touch) return;

      const dx = touch.clientX - touchStartX;
      const dy = touch.clientY - touchStartY;
      const elapsed = event.timeStamp - touchStartTime;
      touchStartTime = 0;

      if (elapsed > 900) return;
      if (Math.abs(dx) < 60) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.4) return;

      cycle(dx < 0 ? 1 : -1);
    },
    { passive: true },
  );

  detail.addEventListener(
    "touchcancel",
    () => {
      touchStartTime = 0;
    },
    { passive: true },
  );

  detail.addEventListener("scroll", updateOverflow, { passive: true });
  document.addEventListener("keydown", onKeydown);

  indexTrack.addEventListener("transitionend", (event) => {
    if (event.propertyName === "transform") finishRoll();
  });

  if (wheelQuery.addEventListener) {
    wheelQuery.addEventListener("change", setupMode);
  } else {
    wheelQuery.addListener(setupMode);
  }

  let resizeFrame = 0;
  window.addEventListener(
    "resize",
    () => {
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0;
        setupMode();
        updateOverflow();
      });
    },
    { passive: true },
  );

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => {
      if (!isAnimating) syncLayout();
      updateOverflow();
    });
    observer.observe(detail);
  }

  // ---------- Init ----------

  if (countLabel) countLabel.textContent = pad(count);
  if (shortcutMax) shortcutMax.textContent = String(count);
  numberProjects();

  activeSlug = selectFromHash();
  applyActiveStyles();
  setupMode();
  showPanel({ animate: false, updateUrl: false });
  updateOverflow();

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      syncLayout();
      updateOverflow();
    });
  }
})();
