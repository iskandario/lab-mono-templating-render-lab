(() => {
  // site/js/telegram.js
  var PAPER = "#f4efe6";
  function versionAtLeast(tg, version) {
    return typeof tg?.isVersionAtLeast === "function" ? tg.isVersionAtLeast(version) : false;
  }
  function callbackValue(method, key, value) {
    return new Promise((resolve) => method(key, value, (error, result) => resolve({ error, result })));
  }
  function safe(action) {
    try {
      return action();
    } catch {
      return void 0;
    }
  }
  function createTelegramAdapter({ onThemeChange } = {}) {
    const tg = window.Telegram?.WebApp || null;
    function applyTheme() {
      const theme = tg?.themeParams || {};
      const root = document.documentElement;
      root.style.setProperty("--tg-bg", theme.bg_color || PAPER);
      root.style.setProperty("--tg-text", theme.text_color || "#221c2a");
      root.style.setProperty("--tg-hint", theme.hint_color || "rgba(34,28,42,.58)");
      root.style.setProperty("--tg-button", theme.button_color || "#43117b");
      root.style.setProperty("--tg-button-text", theme.button_text_color || "#fff");
      onThemeChange?.(theme);
    }
    function init() {
      if (!tg) return { embedded: false, version: "web" };
      safe(() => tg.ready?.());
      safe(() => tg.expand?.());
      if (versionAtLeast(tg, "6.1")) {
        safe(() => tg.setHeaderColor?.(PAPER));
        safe(() => tg.setBackgroundColor?.(PAPER));
      }
      if (versionAtLeast(tg, "7.10")) safe(() => tg.setBottomBarColor?.(PAPER));
      if (versionAtLeast(tg, "7.7")) safe(() => tg.disableVerticalSwipes?.());
      safe(() => tg.onEvent?.("themeChanged", applyTheme));
      applyTheme();
      return { embedded: true, version: tg.version || "unknown", platform: tg.platform || "unknown" };
    }
    function haptic(type = "selection") {
      const h = tg?.HapticFeedback;
      if (!h || !versionAtLeast(tg, "6.1")) return;
      if (type === "impact") safe(() => h.impactOccurred?.("light"));
      else if (type === "notification") safe(() => h.notificationOccurred?.("success"));
      else safe(() => h.selectionChanged?.());
    }
    async function saveState(key, value) {
      localStorage.setItem(key, value);
      const device = tg?.DeviceStorage;
      if (versionAtLeast(tg, "9.0") && device?.setItem) {
        try {
          return await callbackValue(device.setItem.bind(device), key, value);
        } catch {
        }
      }
      const cloud = tg?.CloudStorage;
      if (versionAtLeast(tg, "6.9") && cloud?.setItem && value.length <= 4096) {
        try {
          return await callbackValue(cloud.setItem.bind(cloud), key, value);
        } catch {
        }
      }
      return { error: null, result: false };
    }
    async function loadState(key) {
      const device = tg?.DeviceStorage;
      if (versionAtLeast(tg, "9.0") && device?.getItem) {
        try {
          const { error, result } = await new Promise((resolve) => device.getItem(key, (e, v) => resolve({ error: e, result: v })));
          if (!error && result) return result;
        } catch {
        }
      }
      const cloud = tg?.CloudStorage;
      if (versionAtLeast(tg, "6.9") && cloud?.getItem) {
        try {
          const { error, result } = await new Promise((resolve) => cloud.getItem(key, (e, v) => resolve({ error: e, result: v })));
          if (!error && result) return result;
        } catch {
        }
      }
      return localStorage.getItem(key);
    }
    function openSettings() {
      safe(() => tg?.SettingsButton?.show?.());
      safe(() => tg?.SettingsButton?.onClick?.(() => safe(() => tg.showPopup?.({ title: "Papergram", message: "\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u0431\u0443\u0434\u0443\u0442 \u0437\u0434\u0435\u0441\u044C.", buttons: [{ type: "close", text: "\u043F\u043E\u043D\u044F\u0442\u043D\u043E" }] }))));
    }
    function fullscreen() {
      if (versionAtLeast(tg, "8.0")) safe(() => tg.requestFullscreen?.());
      else safe(() => tg?.expand?.());
      haptic("impact");
    }
    function share(url) {
      return shareLink(url, "papergram");
    }
    function shareLink(url, text = "papergram") {
      const telegramShare = `https://t.me/share/url?url=${encodeURIComponent(url)}${text ? `&text=${encodeURIComponent(text)}` : ""}`;
      if (tg?.openTelegramLink) return safe(() => tg.openTelegramLink(telegramShare));
      if (navigator.share) return navigator.share({ title: "papergram", text, url }).catch(() => false);
      if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(url).then(() => true).catch(() => false);
      return false;
    }
    function sharePreparedMessage(messageId) {
      if (!tg?.shareMessage || !versionAtLeast(tg, "8.0") || !messageId) return Promise.resolve(false);
      return new Promise((resolve) => {
        try {
          tg.shareMessage(messageId, (result) => resolve(result === true));
        } catch {
          resolve(false);
        }
      });
    }
    async function prepareShare(paperId, url) {
      const initData = tg?.initData;
      if (!initData || !paperId || !url) return null;
      try {
        const response = await fetch(new URL("api/papergram.php", location.href), { method: "POST", headers: { "Content-Type": "application/json", "X-Telegram-Init-Data": initData }, body: JSON.stringify({ paper_id: paperId, paper_url: url }) });
        if (!response.ok) return null;
        const payload = await response.json();
        return payload?.ok && payload.id ? payload : null;
      } catch {
        return null;
      }
    }
    function shareStory(url) {
      if (tg?.shareToStory && /^https:\/\//.test(url)) return safe(() => tg.shareToStory(url, { text: "my paper internet" }));
      return false;
    }
    return { tg, init, haptic, saveState, loadState, openSettings, fullscreen, share, shareLink, sharePreparedMessage, prepareShare, shareStory, isTelegram: !!tg };
  }

  // site/js/paper-store.js
  var STORAGE_KEY = "papergram-canvas-v9";
  var sources = Array.from({ length: 18 }, (_, i) => `assets/papergram/\u0421\u043A\u0430\u043D ${42 + i}.jpg`);
  var seed = {
    camera: { x: 0, y: 0, zoom: 0.72 },
    objects: sources.map((src, i) => ({
      id: `seed-${i}`,
      src,
      x: [-400, -240, -80, 80, 240, 400, -390, -230, -70, 90, 250, 390, -400, -240, -80, 80, 240, 400][i],
      y: [-220, -255, -195, -235, -205, -245, -25, -65, -5, -45, -15, -70, 175, 125, 190, 145, 180, 120][i],
      w: [155, 175, 145, 170, 150, 180, 165, 155, 185, 150, 175, 145, 180, 155, 170, 145, 180, 160][i],
      r: [-3, 2, 4, -2, 3, -1, 2, -3, 1, -2, 3, -1, -2, 3, -4, 2, -2, 3][i]
    }))
  };
  function parse(value) {
    try {
      return value ? JSON.parse(value) : null;
    } catch {
      return null;
    }
  }
  function normalize(state) {
    if (!state?.objects?.length) return state;
    state.objects = state.objects.filter((item) => typeof item.src === "string" && !item.src.startsWith("blob:"));
    return state;
  }
  function createPaperStore(telegram2) {
    const saved = parse(localStorage.getItem(STORAGE_KEY));
    const savedState = normalize(saved?.objects?.length ? saved : null);
    let state = savedState?.objects?.length ? savedState : structuredClone(seed);
    let saveTimer;
    return {
      get() {
        return state;
      },
      async hydrate() {
        const remote = parse(await telegram2.loadState(STORAGE_KEY));
        const normalized = normalize(remote);
        if (normalized?.objects?.length) state = normalized;
        return state;
      },
      scheduleSave() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => telegram2.saveState(STORAGE_KEY, JSON.stringify(state)), 120);
      },
      saveNow() {
        return telegram2.saveState(STORAGE_KEY, JSON.stringify(state));
      },
      reset() {
        state = structuredClone(seed);
        this.scheduleSave();
        return state;
      }
    };
  }

  // site/js/paper-material.js
  var InteractionState = Object.freeze({ REST: "rest", TOUCHED: "touched", LIFTED: "lifted", MOVING: "moving", OPENING: "opening", DISCARDED: "discarded" });
  var Material = class {
    constructor({ name, density = 1, thickness = 1, ink = "#43117b", surface = "paper" } = {}) {
      Object.assign(this, { name, density, thickness, ink, surface });
    }
  };
  var Surface = class {
    constructor({ texture = "paper-scan", lightResponse = "soft", friction = 0.92 } = {}) {
      Object.assign(this, { texture, lightResponse, friction });
    }
  };
  var Edge = class {
    constructor({ softness = 0.12, tint = "rgba(34,28,42,.18)" } = {}) {
      Object.assign(this, { softness, tint });
    }
  };
  var ContactShadow = class {
    constructor({ rest = "0 10px 24px rgba(34,24,17,.14)", lifted = "0 22px 40px rgba(34,24,17,.28)" } = {}) {
      Object.assign(this, { rest, lifted });
    }
  };
  var LightSource = class {
    constructor({ direction = "top-left", warmth = 0.08 } = {}) {
      Object.assign(this, { direction, warmth });
    }
  };
  var InkLayer = class {
    constructor({ color = "#43117b", printDensity = 0.86 } = {}) {
      Object.assign(this, { color, printDensity });
    }
  };
  var SpatialTransform = class {
    constructor(model = {}) {
      this.model = model;
    }
    get x() {
      return this.model.x || 0;
    }
    set x(value) {
      this.model.x = value;
    }
    get y() {
      return this.model.y || 0;
    }
    set y(value) {
      this.model.y = value;
    }
    get scale() {
      return this.model.w || 0;
    }
    set scale(value) {
      this.model.w = value;
    }
    get rotation() {
      return this.model.r || 0;
    }
    set rotation(value) {
      this.model.r = value;
    }
  };
  var PhysicalObject = class {
    constructor(model, { material, surface, edge, shadow, light, ink } = {}) {
      this.model = model;
      this.material = material || new Material();
      this.surface = surface || new Surface();
      this.edge = edge || new Edge();
      this.shadow = shadow || new ContactShadow();
      this.light = light || new LightSource();
      this.ink = ink || new InkLayer();
      this.transform = new SpatialTransform(model);
      this.state = InteractionState.REST;
    }
    setState(state) {
      this.state = state;
      return this;
    }
  };
  var PaperObject = class extends PhysicalObject {
    constructor(model) {
      super(model, { material: new Material({ name: "paper", density: 0.72, thickness: 0.8 }), surface: new Surface(), edge: new Edge({ softness: 0.18 }), shadow: new ContactShadow(), ink: new InkLayer() });
    }
  };
  var PhysicalTransition = class {
    constructor(name, { duration = 240, easing = "cubic-bezier(.2,.8,.25,1)" } = {}) {
      Object.assign(this, { name, duration, easing });
    }
  };
  var paperMaterialSystem = Object.freeze({
    paper: new Material({ name: "paper", density: 0.72, thickness: 0.8 }),
    ink: new InkLayer(),
    surface: new Surface(),
    rest: new PhysicalTransition("rest", { duration: 180 }),
    lift: new PhysicalTransition("lift", { duration: 220 }),
    settle: new PhysicalTransition("settle", { duration: 360 }),
    discard: new PhysicalTransition("discard", { duration: 720 })
  });

  // site/js/paper-canvas.js
  var PAPER_GESTURE_STATES = Object.freeze({ IDLE: "IDLE", PENDING_TAP: "PENDING_TAP", CAMERA_PAN: "CAMERA_PAN", CAMERA_PINCH: "CAMERA_PINCH", OBJECT_SELECTED: "OBJECT_SELECTED", OBJECT_LIFTED: "OBJECT_LIFTED", OBJECT_DRAG: "OBJECT_DRAG", OBJECT_TRANSFORM: "OBJECT_TRANSFORM", GESTURE_CANCELLED: "GESTURE_CANCELLED" });
  function createPaperCanvas({ canvas, world: world2, status: status2, trashZone: trashZone2, store: store2, onSelect, onChange, onToast, haptic, mode = "browse", onOpen }) {
    const state = store2.get();
    const pointers = /* @__PURE__ */ new Map();
    const history = [];
    let interactionMode = mode;
    let gesture = { state: PAPER_GESTURE_STATES.IDLE };
    let selectedId = null;
    let inertiaFrame = null;
    let cameraVelocity = { x: 0, y: 0 };
    const physicalObjects = /* @__PURE__ */ new Map();
    const selectedObject = () => {
      const id = gesture.objectId || selectedId;
      return id ? state.objects.find((item) => item.id === id) : null;
    };
    const screenToWorld = (sx, sy) => ({ x: (sx - innerWidth / 2 - state.camera.x) / state.camera.zoom, y: (sy - innerHeight / 2 - state.camera.y) / state.camera.zoom });
    const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
    const physicalFor = (object) => {
      let physical = physicalObjects.get(object.id);
      if (!physical) {
        physical = new PaperObject(object);
        physicalObjects.set(object.id, physical);
      }
      return physical;
    };
    function renderCamera() {
      const camera = state.camera;
      world2.style.transform = `translate(${innerWidth / 2 + camera.x}px,${innerHeight / 2 + camera.y}px) scale(${camera.zoom})`;
      status2.textContent = `${Math.round(camera.zoom * 100)}%`;
    }
    function renderObject(object) {
      const physical = physicalFor(object);
      let element = document.querySelector(`[data-id="${object.id}"]`);
      if (!element) {
        element = document.createElement("article");
        element.className = "paper-object";
        element.dataset.id = object.id;
        element.innerHTML = '<img draggable="false">';
        world2.appendChild(element);
      }
      element.style.width = `${object.w}px`;
      element.style.height = `${object.w}px`;
      element.style.left = `${object.x}px`;
      element.style.top = `${object.y}px`;
      element.style.setProperty("--paper-rotation", `${object.r}deg`);
      element.style.transform = `translate(-50%,-50%) rotate(${object.r}deg)`;
      const image = element.querySelector("img");
      image.decoding = "async";
      image.loading = "lazy";
      image.src = object.src;
      const lifted = gesture.objectId === object.id && [PAPER_GESTURE_STATES.OBJECT_LIFTED, PAPER_GESTURE_STATES.OBJECT_DRAG, PAPER_GESTURE_STATES.OBJECT_TRANSFORM].includes(gesture.state);
      physical.setState(lifted ? InteractionState.LIFTED : InteractionState.REST);
      element.dataset.material = physical.material.name;
      element.dataset.interactionState = physical.state;
      element.classList.toggle("lifted", lifted);
      if (object.arriving) {
        element.classList.add("arriving");
        delete object.arriving;
        setTimeout(() => element.classList.remove("arriving"), 460);
      }
    }
    function render() {
      state.objects.forEach(renderObject);
      renderCamera();
    }
    function select(element) {
      document.querySelectorAll(".selected").forEach((item) => item.classList.remove("selected"));
      selectedId = element?.dataset.id || null;
      if (element) element.classList.add("selected");
      onSelect?.(element ? state.objects.find((item) => item.id === element.dataset.id) : null);
    }
    function objectAt(x, y) {
      return document.elementFromPoint(x, y)?.closest(".paper-object") || null;
    }
    function zoomAt(sx, sy, factor) {
      const before = screenToWorld(sx, sy);
      state.camera.zoom = Math.max(0.35, Math.min(3, state.camera.zoom * factor));
      state.camera.x = sx - innerWidth / 2 - before.x * state.camera.zoom;
      state.camera.y = sy - innerHeight / 2 - before.y * state.camera.zoom;
      renderCamera();
    }
    function zoomBy(factor) {
      zoomAt(innerWidth / 2, innerHeight / 2, factor);
      store2.scheduleSave();
      haptic("selection");
    }
    function fit() {
      if (!state.objects.length) return;
      const minX = Math.min(...state.objects.map((item) => item.x - item.w / 2));
      const maxX = Math.max(...state.objects.map((item) => item.x + item.w / 2));
      const minY = Math.min(...state.objects.map((item) => item.y - item.w / 2));
      const maxY = Math.max(...state.objects.map((item) => item.y + item.w / 2));
      const padding = 100;
      const scale = Math.min((innerWidth - padding * 2) / (maxX - minX), (innerHeight - padding * 2) / (maxY - minY), 1.1);
      state.camera.zoom = Math.max(0.35, Math.min(1.1, scale));
      state.camera.x = -(minX + maxX) / 2 * state.camera.zoom;
      state.camera.y = -(minY + maxY) / 2 * state.camera.zoom;
      renderCamera();
      store2.scheduleSave();
      haptic("selection");
    }
    function remember(object) {
      if (!object || gesture.remembered) return;
      history.push({ id: object.id, x: object.x, y: object.y, w: object.w, r: object.r });
      if (history.length > 20) history.shift();
      gesture.remembered = true;
    }
    function undo() {
      const previous = history.pop();
      const object = previous && state.objects.find((item) => item.id === previous.id);
      if (!object) return false;
      Object.assign(object, previous);
      renderObject(object);
      store2.scheduleSave();
      onChange?.();
      onToast?.("\u0432\u043E\u0437\u0432\u0440\u0430\u0449\u0435\u043D\u043E");
      haptic("selection");
      return true;
    }
    function resetGesture() {
      const object = selectedObject();
      if (object) renderObject(object);
      gesture = { state: PAPER_GESTURE_STATES.IDLE };
      canvas.classList.remove("is-dragging");
    }
    function setTrashVisible(visible) {
      if (!trashZone2) return;
      if (visible) {
        trashZone2.hidden = false;
        requestAnimationFrame(() => trashZone2.classList.add("is-visible"));
      } else {
        trashZone2.classList.remove("is-visible", "is-active");
        setTimeout(() => {
          if (!trashZone2.classList.contains("is-visible")) trashZone2.hidden = true;
        }, 220);
      }
    }
    function isOverTrash(x, y) {
      if (!trashZone2 || trashZone2.hidden) return false;
      const r = trashZone2.getBoundingClientRect();
      return x >= r.left - 18 && x <= r.right + 18 && y >= r.top - 18 && y <= r.bottom + 18;
    }
    function setTrashActive(active) {
      trashZone2?.classList.toggle("is-active", active);
    }
    function discard(object) {
      if (!object) return;
      const element = document.querySelector(`[data-id="${object.id}"]`);
      if (!element) return;
      history.push({ deleted: true, object: structuredClone(object) });
      state.objects = state.objects.filter((item) => item.id !== object.id);
      selectedId = null;
      onSelect?.(null);
      element.classList.add("crumpling");
      const removeAfterAnimation = () => {
        if (element.isConnected) element.remove();
      };
      element.addEventListener("animationend", removeAfterAnimation, { once: true });
      setTimeout(removeAfterAnimation, 900);
      store2.scheduleSave();
      onChange?.();
      onToast?.("\u0431\u0443\u043C\u0430\u0433\u0430 \u0441\u043C\u044F\u043B\u0430\u0441\u044C");
      haptic("notification");
    }
    function beginPinch() {
      const [first, second] = [...pointers.values()];
      const mid = midpoint(first, second);
      const object = selectedObject();
      const firstPaper = objectAt(first.x, first.y);
      const secondPaper = objectAt(second.x, second.y);
      const touchingSelectedPaper = object && interactionMode === "edit" && firstPaper?.dataset.id === object.id && secondPaper?.dataset.id === object.id;
      if (touchingSelectedPaper) {
        gesture = { state: PAPER_GESTURE_STATES.OBJECT_TRANSFORM, objectId: object.id, startDist: distance(first, second), startAngle: angle(first, second), startW: object.w, startR: object.r, anchor: screenToWorld(mid.x, mid.y), remembered: false };
        remember(object);
        haptic("impact");
        return;
      }
      gesture = { state: PAPER_GESTURE_STATES.CAMERA_PINCH, startDist: distance(first, second), startZoom: state.camera.zoom, anchor: screenToWorld(mid.x, mid.y) };
      haptic("impact");
    }
    function stopInertia() {
      if (inertiaFrame) cancelAnimationFrame(inertiaFrame);
      inertiaFrame = null;
      cameraVelocity = { x: 0, y: 0 };
    }
    function startInertia() {
      stopInertia();
      if (Math.hypot(cameraVelocity.x, cameraVelocity.y) < 0.35) return;
      let frames = 0;
      const tick = () => {
        cameraVelocity.x *= 0.92;
        cameraVelocity.y *= 0.92;
        state.camera.x += cameraVelocity.x;
        state.camera.y += cameraVelocity.y;
        renderCamera();
        if (++frames < 42 && Math.hypot(cameraVelocity.x, cameraVelocity.y) > 0.25) inertiaFrame = requestAnimationFrame(tick);
        else {
          inertiaFrame = null;
          store2.scheduleSave();
        }
      };
      inertiaFrame = requestAnimationFrame(tick);
    }
    function moveObject(event) {
      const object = selectedObject();
      if (!object) return;
      if (gesture.state !== PAPER_GESTURE_STATES.OBJECT_DRAG) {
        remember(object);
        gesture.state = PAPER_GESTURE_STATES.OBJECT_DRAG;
        setTrashVisible(true);
        haptic("impact");
      }
      const point = screenToWorld(event.clientX, event.clientY);
      object.x = point.x - gesture.dx;
      object.y = point.y - gesture.dy;
      renderObject(object);
    }
    function bind() {
      canvas.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        stopInertia();
        canvas.setPointerCapture?.(event.pointerId);
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.size === 2) {
          clearTimeout(gesture.holdTimer);
          beginPinch();
          return;
        }
        const element = objectAt(event.clientX, event.clientY);
        if (element) {
          const object = state.objects.find((item) => item.id === element.dataset.id);
          const point = screenToWorld(event.clientX, event.clientY);
          select(element);
          gesture = { state: PAPER_GESTURE_STATES.OBJECT_SELECTED, objectId: object.id, dx: point.x - object.x, dy: point.y - object.y, startX: event.clientX, startY: event.clientY, moved: false, remembered: false, holdTimer: setTimeout(() => {
            if (gesture.state === PAPER_GESTURE_STATES.OBJECT_SELECTED) {
              gesture.state = PAPER_GESTURE_STATES.OBJECT_LIFTED;
              renderObject(object);
              haptic("impact");
            }
          }, 180) };
        } else {
          gesture = { state: PAPER_GESTURE_STATES.CAMERA_PAN, startX: event.clientX, startY: event.clientY, lastMoveX: event.clientX, lastMoveY: event.clientY, lastMoveTime: performance.now(), startCamera: { ...state.camera }, moved: false };
          select(null);
        }
        canvas.classList.add("is-dragging");
      }, { passive: false });
      canvas.addEventListener("pointermove", (event) => {
        if (!pointers.has(event.pointerId)) return;
        event.preventDefault();
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.size >= 2 && [PAPER_GESTURE_STATES.CAMERA_PINCH, PAPER_GESTURE_STATES.OBJECT_TRANSFORM].includes(gesture.state)) {
          const [first, second] = [...pointers.values()];
          const mid = midpoint(first, second);
          const ratio = distance(first, second) / gesture.startDist;
          if (gesture.state === PAPER_GESTURE_STATES.CAMERA_PINCH) {
            state.camera.zoom = Math.max(0.35, Math.min(3, gesture.startZoom * ratio));
            state.camera.x = mid.x - innerWidth / 2 - gesture.anchor.x * state.camera.zoom;
            state.camera.y = mid.y - innerHeight / 2 - gesture.anchor.y * state.camera.zoom;
            renderCamera();
          } else {
            const object = selectedObject();
            if (object) {
              object.w = Math.max(90, Math.min(420, gesture.startW * ratio));
              object.r = gesture.startR + (angle(first, second) - gesture.startAngle) * 180 / Math.PI;
              renderObject(object);
            }
          }
          return;
        }
        const moved = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) > 4;
        gesture.moved = gesture.moved || moved;
        if (gesture.state === PAPER_GESTURE_STATES.CAMERA_PAN) {
          const now = performance.now();
          const dt = Math.max(8, now - (gesture.lastMoveTime || now));
          const dx = event.clientX - gesture.lastMoveX;
          const dy = event.clientY - gesture.lastMoveY;
          cameraVelocity = { x: dx / dt * 16, y: dy / dt * 16 };
          gesture.lastMoveTime = now;
          gesture.lastMoveX = event.clientX;
          gesture.lastMoveY = event.clientY;
          state.camera.x = gesture.startCamera.x + event.clientX - gesture.startX;
          state.camera.y = gesture.startCamera.y + event.clientY - gesture.startY;
          renderCamera();
        } else if (gesture.objectId && gesture.moved && [PAPER_GESTURE_STATES.OBJECT_SELECTED, PAPER_GESTURE_STATES.OBJECT_LIFTED, PAPER_GESTURE_STATES.OBJECT_DRAG].includes(gesture.state)) {
          moveObject(event);
          setTrashActive(isOverTrash(event.clientX, event.clientY));
        }
      }, { passive: false });
      function endPointer(event) {
        const finished = gesture;
        clearTimeout(finished?.holdTimer);
        pointers.delete(event.pointerId);
        if (!pointers.size) {
          const draggedObject = finished?.objectId && state.objects.find((item) => item.id === finished.objectId);
          if (draggedObject && [PAPER_GESTURE_STATES.OBJECT_DRAG, PAPER_GESTURE_STATES.OBJECT_LIFTED].includes(finished?.state) && isOverTrash(event.clientX, event.clientY)) {
            setTrashActive(false);
            setTrashVisible(false);
            discard(draggedObject);
            resetGesture();
            return;
          }
          if (finished?.state === PAPER_GESTURE_STATES.OBJECT_SELECTED && !finished.moved && interactionMode === "browse") {
            const element = objectAt(event.clientX, event.clientY);
            const object = element && state.objects.find((item) => item.id === element.dataset.id);
            if (object) onOpen?.(object);
          }
          if ([PAPER_GESTURE_STATES.OBJECT_DRAG, PAPER_GESTURE_STATES.OBJECT_TRANSFORM, PAPER_GESTURE_STATES.CAMERA_PAN].includes(finished?.state)) {
            store2.scheduleSave();
            onChange?.();
          }
          if (finished?.state === PAPER_GESTURE_STATES.CAMERA_PAN) startInertia();
          setTrashActive(false);
          setTrashVisible(false);
          resetGesture();
        } else if (pointers.size === 1 && [PAPER_GESTURE_STATES.CAMERA_PINCH, PAPER_GESTURE_STATES.OBJECT_TRANSFORM].includes(finished?.state)) {
          const [point] = pointers.values();
          gesture = { state: PAPER_GESTURE_STATES.CAMERA_PAN, startX: point.x, startY: point.y, lastMoveX: point.x, lastMoveY: point.y, lastMoveTime: performance.now(), startCamera: { ...state.camera }, moved: false };
        }
      }
      canvas.addEventListener("pointerup", endPointer);
      canvas.addEventListener("pointercancel", () => {
        pointers.clear();
        setTrashActive(false);
        setTrashVisible(false);
        gesture = { state: PAPER_GESTURE_STATES.GESTURE_CANCELLED };
        resetGesture();
      });
      canvas.addEventListener("wheel", (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        const object = selectedObject();
        if (object && event.shiftKey) {
          remember(object);
          object.r = (object.r + event.deltaY * 0.28) % 360;
          renderObject(object);
        } else if (object && event.altKey) {
          remember(object);
          object.w = Math.max(90, Math.min(420, object.w * Math.exp(-event.deltaY * 1e-3)));
          renderObject(object);
        } else if (event.ctrlKey || event.metaKey) zoomAt(event.clientX, event.clientY, event.deltaY < 0 ? 1.1 : 0.91);
        else {
          state.camera.x -= event.deltaX;
          state.camera.y -= event.deltaY;
          renderCamera();
        }
        store2.scheduleSave();
      }, { capture: true, passive: false });
      canvas.addEventListener("dblclick", (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        const element = objectAt(event.clientX, event.clientY);
        if (!element) return;
        const object = state.objects.find((item) => item.id === element.dataset.id);
        select(element);
        zoomAt(event.clientX, event.clientY, 1.65);
        state.camera.x = -object.x * state.camera.zoom;
        state.camera.y = -object.y * state.camera.zoom;
        renderCamera();
        store2.scheduleSave();
        onToast?.("\u043F\u0440\u0438\u0431\u043B\u0438\u0436\u0435\u043D\u043E");
        haptic("impact");
      }, { capture: true });
      addEventListener("keydown", (event) => {
        if (event.target instanceof HTMLInput || event.target instanceof HTMLTextArea) return;
        if (event.key === "+" || event.key === "=") {
          event.preventDefault();
          zoomBy(1.15);
        } else if (event.key === "-" || event.key === "_") {
          event.preventDefault();
          zoomBy(0.87);
        } else if (event.key === "0") {
          event.preventDefault();
          fit();
        }
      });
      addEventListener("resize", renderCamera);
    }
    return { state, render, bind, fit, zoomBy, select, renderObject, screenToWorld, undo, setMode(next) {
      interactionMode = next;
      canvas.classList.toggle("edit-mode", next === "edit");
    } };
  }

  // site/js/main.js
  var app = document.getElementById("app");
  var canvasEl = document.getElementById("canvas");
  var world = document.getElementById("world");
  var input = document.getElementById("photoInput");
  var toastEl = document.getElementById("toast");
  var status = document.getElementById("status");
  var modal = document.getElementById("paperModal");
  var modalImage = document.getElementById("paperModalImage");
  var modalTitle = document.getElementById("paperModalTitle");
  var trashZone = document.getElementById("trashZone");
  var toastTimer;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1600);
  }
  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  var telegram = createTelegramAdapter({ onThemeChange: (theme) => {
    document.documentElement.style.setProperty("--ink", theme.text_color || "#221c2a");
  } });
  telegram.init();
  var store = createPaperStore(telegram);
  var paper;
  async function bootstrap() {
    await store.hydrate();
    paper = createPaperCanvas({ canvas: canvasEl, world, status, trashZone, store, onToast: toast, haptic: telegram.haptic, onOpen: openPaper, onSelect: (object) => {
      app.classList.toggle("has-selection", Boolean(object));
    } });
    paper.bind();
    paper.render();
    function openPaper(object) {
      modalImage.src = object.src;
      modalImage.dataset.paperId = object.id;
      modalTitle.textContent = object.title || "\u043C\u043E\u043C\u0435\u043D\u0442";
      modal.hidden = false;
      telegram.haptic("selection");
    }
    function closePaper() {
      modal.hidden = true;
      modalImage.removeAttribute("src");
    }
    async function addPaper(file) {
      if (!file) return;
      const src = await fileToDataUrl(file);
      const p = paper.screenToWorld(innerWidth / 2, innerHeight / 2), o = { id: `photo-${Date.now()}`, src, x: p.x, y: p.y, w: 190, r: -2 };
      o.arriving = true;
      store.get().objects.push(o);
      paper.renderObject(o);
      paper.select(document.querySelector(`[data-id="${o.id}"]`));
      store.scheduleSave();
      telegram.haptic("notification");
      toast("\u0431\u0443\u043C\u0430\u0433\u0430 \u043F\u043E\u044F\u0432\u0438\u043B\u0430\u0441\u044C");
      input.value = "";
    }
    input.addEventListener("change", () => addPaper(input.files?.[0]).catch(() => toast("\u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0431\u0443\u043C\u0430\u0433\u0443")));
    document.getElementById("addPaper").addEventListener("click", () => {
      telegram.haptic("selection");
      input.click();
    });
    document.getElementById("fitPaper").addEventListener("click", () => {
      paper.fit();
      toast("\u0432\u0435\u0441\u044C \u043C\u0438\u0440 \u043F\u0435\u0440\u0435\u0434 \u0433\u043B\u0430\u0437\u0430\u043C\u0438");
    });
    document.getElementById("zoomOut").addEventListener("click", () => paper.zoomBy(0.82));
    document.getElementById("zoomIn").addEventListener("click", () => paper.zoomBy(1.22));
    document.getElementById("fullPaper").addEventListener("click", () => telegram.fullscreen());
    async function sharePaperObject(object) {
      telegram.haptic("selection");
      if (object?.preparedMessageId) {
        toast("\u0432\u044B\u0431\u0435\u0440\u0438 \u0447\u0430\u0442");
        const sent = await telegram.sharePreparedMessage(object.preparedMessageId);
        toast(sent ? "\u0431\u0443\u043C\u0430\u0436\u043A\u0430 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0430" : "\u043E\u0442\u043F\u0440\u0430\u0432\u043A\u0430 \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u0430");
        return sent;
      }
      const url = new URL(location.href);
      if (object?.id) url.searchParams.set("paper", object.id);
      const prepared = await telegram.prepareShare(object?.id || "world", url.toString());
      if (prepared?.id) {
        toast("\u0432\u044B\u0431\u0435\u0440\u0438 \u0447\u0430\u0442");
        const sent = await telegram.sharePreparedMessage(prepared.id);
        toast(sent ? "\u0431\u0443\u043C\u0430\u0436\u043A\u0430 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0430" : "\u043E\u0442\u043F\u0440\u0430\u0432\u043A\u0430 \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u0430");
        return sent;
      }
      telegram.shareLink(url.toString(), "\u0431\u0443\u043C\u0430\u0436\u043A\u0430 \u0438\u0437 papergram");
      toast("\u0432\u044B\u0431\u0435\u0440\u0438 \u0447\u0430\u0442");
      return true;
    }
    document.getElementById("sharePaper").addEventListener("click", () => sharePaperObject({ id: "world" }));
    document.getElementById("paperModalClose").addEventListener("click", closePaper);
    document.getElementById("paperModal").addEventListener("click", (e) => {
      if (e.target === modal) closePaper();
    });
    document.getElementById("paperModalShare").addEventListener("click", () => {
      const id = modalImage.dataset.paperId;
      const object = store.get().objects.find((item) => item.id === id);
      sharePaperObject(object);
    });
    document.getElementById("editPaper").addEventListener("click", (e) => {
      const active = !app.classList.contains("is-editing");
      app.classList.toggle("is-editing", active);
      e.currentTarget.setAttribute("aria-pressed", String(active));
      e.currentTarget.querySelector(".label").textContent = active ? "\u0433\u043E\u0442\u043E\u0432\u043E" : "\u0434\u0432\u0438\u0433\u0430\u0442\u044C";
      paper.setMode(active ? "edit" : "browse");
      toast(active ? "\u043F\u0435\u0440\u0435\u0442\u0430\u0441\u043A\u0438\u0432\u0430\u0439 \u0431\u0443\u043C\u0430\u0433\u0443" : "\u0440\u0435\u0436\u0438\u043C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430");
      telegram.haptic("selection");
    });
    const menu = document.getElementById("paperMenu"), menuButton = document.getElementById("settingsPaper");
    const closeMenu = () => {
      menu.hidden = true;
      menuButton.setAttribute("aria-expanded", "false");
    };
    menuButton.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      const open = menu.hasAttribute("hidden");
      if (open) menu.removeAttribute("hidden");
      else menu.setAttribute("hidden", "");
      menuButton.setAttribute("aria-expanded", String(open));
      telegram.haptic("selection");
    };
    canvasEl.addEventListener("pointerdown", closeMenu, { capture: true });
    ["fullPaper", "sharePaper", "editPaper"].forEach((id) => document.getElementById(id).addEventListener("click", closeMenu, { capture: true }));
  }
  bootstrap().catch((error) => console.error("Papergram bootstrap failed", error));
})();
