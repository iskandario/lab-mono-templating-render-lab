import {InteractionState, PaperObject} from './paper-material.js';

export const PAPER_GESTURE_STATES = Object.freeze({ IDLE: 'IDLE', PENDING_TAP: 'PENDING_TAP', CAMERA_PAN: 'CAMERA_PAN', CAMERA_PINCH: 'CAMERA_PINCH', OBJECT_SELECTED: 'OBJECT_SELECTED', OBJECT_LIFTED: 'OBJECT_LIFTED', OBJECT_DRAG: 'OBJECT_DRAG', OBJECT_TRANSFORM: 'OBJECT_TRANSFORM', GESTURE_CANCELLED: 'GESTURE_CANCELLED' });

export function createPaperCanvas({ canvas, world, status, trashZone, store, onSelect, onChange, onToast, haptic, mode = 'browse', onOpen }) {
  const state = store.get();
  const pointers = new Map();
  const history = [];
  let interactionMode = mode;
  let gesture = { state: PAPER_GESTURE_STATES.IDLE };
  let selectedId = null;
  let inertiaFrame = null;
  let cameraVelocity = { x: 0, y: 0 };
  const physicalObjects = new Map();
  const selectedObject = () => { const id = gesture.objectId || selectedId; return id ? state.objects.find((item) => item.id === id) : null; };
  const screenToWorld = (sx, sy) => ({ x: (sx - innerWidth / 2 - state.camera.x) / state.camera.zoom, y: (sy - innerHeight / 2 - state.camera.y) / state.camera.zoom });
  const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const physicalFor = (object) => { let physical = physicalObjects.get(object.id); if (!physical) { physical = new PaperObject(object); physicalObjects.set(object.id, physical); } return physical; };

  function renderCamera() {
    const camera = state.camera;
    world.style.transform = `translate(${innerWidth / 2 + camera.x}px,${innerHeight / 2 + camera.y}px) scale(${camera.zoom})`;
    status.textContent = `${Math.round(camera.zoom * 100)}%`;
  }
  function renderObject(object) {
    const physical = physicalFor(object);
    let element = document.querySelector(`[data-id="${object.id}"]`);
    if (!element) { element = document.createElement('article'); element.className = 'paper-object'; element.dataset.id = object.id; element.innerHTML = '<img draggable="false">'; world.appendChild(element); }
    element.style.width = `${object.w}px`; element.style.height = `${object.w}px`; element.style.left = `${object.x}px`; element.style.top = `${object.y}px`; element.style.setProperty('--paper-rotation', `${object.r}deg`); element.style.transform = `translate(-50%,-50%) rotate(${object.r}deg)`;
    const image = element.querySelector('img'); image.decoding = 'async'; image.loading = 'lazy'; image.src = object.src;
    const lifted = gesture.objectId === object.id && [PAPER_GESTURE_STATES.OBJECT_LIFTED, PAPER_GESTURE_STATES.OBJECT_DRAG, PAPER_GESTURE_STATES.OBJECT_TRANSFORM].includes(gesture.state); physical.setState(lifted ? InteractionState.LIFTED : InteractionState.REST); element.dataset.material = physical.material.name; element.dataset.interactionState = physical.state; element.classList.toggle('lifted', lifted);
    if (object.arriving) { element.classList.add('arriving'); delete object.arriving; setTimeout(() => element.classList.remove('arriving'), 460); }
  }
  function render() { state.objects.forEach(renderObject); renderCamera(); }
  function select(element) { document.querySelectorAll('.selected').forEach((item) => item.classList.remove('selected')); selectedId = element?.dataset.id || null; if (element) element.classList.add('selected'); onSelect?.(element ? state.objects.find((item) => item.id === element.dataset.id) : null); }
  function objectAt(x, y) { return document.elementFromPoint(x, y)?.closest('.paper-object') || null; }
  function zoomAt(sx, sy, factor) { const before = screenToWorld(sx, sy); state.camera.zoom = Math.max(0.35, Math.min(3, state.camera.zoom * factor)); state.camera.x = sx - innerWidth / 2 - before.x * state.camera.zoom; state.camera.y = sy - innerHeight / 2 - before.y * state.camera.zoom; renderCamera(); }
  function zoomBy(factor) { zoomAt(innerWidth / 2, innerHeight / 2, factor); store.scheduleSave(); haptic('selection'); }
  function fit() {
    if (!state.objects.length) return;
    const minX = Math.min(...state.objects.map((item) => item.x - item.w / 2)); const maxX = Math.max(...state.objects.map((item) => item.x + item.w / 2)); const minY = Math.min(...state.objects.map((item) => item.y - item.w / 2)); const maxY = Math.max(...state.objects.map((item) => item.y + item.w / 2));
    const padding = 100; const scale = Math.min((innerWidth - padding * 2) / (maxX - minX), (innerHeight - padding * 2) / (maxY - minY), 1.1); state.camera.zoom = Math.max(0.35, Math.min(1.1, scale)); state.camera.x = -(minX + maxX) / 2 * state.camera.zoom; state.camera.y = -(minY + maxY) / 2 * state.camera.zoom; renderCamera(); store.scheduleSave(); haptic('selection');
  }
  function remember(object) { if (!object || gesture.remembered) return; history.push({ id: object.id, x: object.x, y: object.y, w: object.w, r: object.r }); if (history.length > 20) history.shift(); gesture.remembered = true; }
  function undo() { const previous = history.pop(); const object = previous && state.objects.find((item) => item.id === previous.id); if (!object) return false; Object.assign(object, previous); renderObject(object); store.scheduleSave(); onChange?.(); onToast?.('возвращено'); haptic('selection'); return true; }
  function resetGesture() { const object = selectedObject(); if (object) renderObject(object); gesture = { state: PAPER_GESTURE_STATES.IDLE }; canvas.classList.remove('is-dragging'); }
  function setTrashVisible(visible) { if (!trashZone) return; if (visible) { trashZone.hidden = false; requestAnimationFrame(() => trashZone.classList.add('is-visible')); } else { trashZone.classList.remove('is-visible','is-active'); setTimeout(() => { if (!trashZone.classList.contains('is-visible')) trashZone.hidden = true; }, 220); } }
  function isOverTrash(x, y) { if (!trashZone || trashZone.hidden) return false; const r = trashZone.getBoundingClientRect(); return x >= r.left - 18 && x <= r.right + 18 && y >= r.top - 18 && y <= r.bottom + 18; }
  function setTrashActive(active) { trashZone?.classList.toggle('is-active', active); }
  function discard(object) { if (!object) return; const element = document.querySelector(`[data-id="${object.id}"]`); if (!element) return; history.push({ deleted: true, object: structuredClone(object) }); state.objects = state.objects.filter((item) => item.id !== object.id); selectedId = null; onSelect?.(null); element.classList.add('crumpling'); const removeAfterAnimation = () => { if (element.isConnected) element.remove(); }; element.addEventListener('animationend', removeAfterAnimation, { once: true }); setTimeout(removeAfterAnimation, 900); store.scheduleSave(); onChange?.(); onToast?.('бумага смялась'); haptic('notification'); }
  function beginPinch() {
    const [first, second] = [...pointers.values()]; const mid = midpoint(first, second); const object = selectedObject();
    const firstPaper = objectAt(first.x, first.y); const secondPaper = objectAt(second.x, second.y); const touchingSelectedPaper = object && interactionMode === 'edit' && firstPaper?.dataset.id === object.id && secondPaper?.dataset.id === object.id;
    if (touchingSelectedPaper) { gesture = { state: PAPER_GESTURE_STATES.OBJECT_TRANSFORM, objectId: object.id, startDist: distance(first, second), startAngle: angle(first, second), startW: object.w, startR: object.r, anchor: screenToWorld(mid.x, mid.y), remembered: false }; remember(object); haptic('impact'); return; }
    gesture = { state: PAPER_GESTURE_STATES.CAMERA_PINCH, startDist: distance(first, second), startZoom: state.camera.zoom, anchor: screenToWorld(mid.x, mid.y) }; haptic('impact');
  }
  function stopInertia() { if (inertiaFrame) cancelAnimationFrame(inertiaFrame); inertiaFrame = null; cameraVelocity = { x: 0, y: 0 }; }
  function startInertia() { stopInertia(); if (Math.hypot(cameraVelocity.x, cameraVelocity.y) < .35) return; let frames = 0; const tick = () => { cameraVelocity.x *= .92; cameraVelocity.y *= .92; state.camera.x += cameraVelocity.x; state.camera.y += cameraVelocity.y; renderCamera(); if (++frames < 42 && Math.hypot(cameraVelocity.x, cameraVelocity.y) > .25) inertiaFrame = requestAnimationFrame(tick); else { inertiaFrame = null; store.scheduleSave(); } }; inertiaFrame = requestAnimationFrame(tick); }
  function moveObject(event) { const object = selectedObject(); if (!object) return; if (gesture.state !== PAPER_GESTURE_STATES.OBJECT_DRAG) { remember(object); gesture.state = PAPER_GESTURE_STATES.OBJECT_DRAG; setTrashVisible(true); haptic('impact'); } const point = screenToWorld(event.clientX, event.clientY); object.x = point.x - gesture.dx; object.y = point.y - gesture.dy; renderObject(object); }

  function bind() {
    canvas.addEventListener('pointerdown', (event) => {
      event.preventDefault(); stopInertia(); canvas.setPointerCapture?.(event.pointerId); pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2) { clearTimeout(gesture.holdTimer); beginPinch(); return; }
      const element = objectAt(event.clientX, event.clientY);
      if (element) {
        const object = state.objects.find((item) => item.id === element.dataset.id); const point = screenToWorld(event.clientX, event.clientY); select(element);
        gesture = { state: PAPER_GESTURE_STATES.OBJECT_SELECTED, objectId: object.id, dx: point.x - object.x, dy: point.y - object.y, startX: event.clientX, startY: event.clientY, moved: false, remembered: false, holdTimer: setTimeout(() => { if (gesture.state === PAPER_GESTURE_STATES.OBJECT_SELECTED) { gesture.state = PAPER_GESTURE_STATES.OBJECT_LIFTED; renderObject(object); haptic('impact'); } }, 180) };
      } else { gesture = { state: PAPER_GESTURE_STATES.CAMERA_PAN, startX: event.clientX, startY: event.clientY, lastMoveX: event.clientX, lastMoveY: event.clientY, lastMoveTime: performance.now(), startCamera: { ...state.camera }, moved: false }; select(null); }
      canvas.classList.add('is-dragging');
    }, { passive: false });

    canvas.addEventListener('pointermove', (event) => {
      if (!pointers.has(event.pointerId)) return; event.preventDefault(); pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size >= 2 && [PAPER_GESTURE_STATES.CAMERA_PINCH, PAPER_GESTURE_STATES.OBJECT_TRANSFORM].includes(gesture.state)) {
        const [first, second] = [...pointers.values()]; const mid = midpoint(first, second); const ratio = distance(first, second) / gesture.startDist;
        if (gesture.state === PAPER_GESTURE_STATES.CAMERA_PINCH) { state.camera.zoom = Math.max(0.35, Math.min(3, gesture.startZoom * ratio)); state.camera.x = mid.x - innerWidth / 2 - gesture.anchor.x * state.camera.zoom; state.camera.y = mid.y - innerHeight / 2 - gesture.anchor.y * state.camera.zoom; renderCamera(); }
        else { const object = selectedObject(); if (object) { object.w = Math.max(90, Math.min(420, gesture.startW * ratio)); object.r = gesture.startR + (angle(first, second) - gesture.startAngle) * 180 / Math.PI; renderObject(object); } }
        return;
      }
      const moved = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) > 4; gesture.moved = gesture.moved || moved;
      if (gesture.state === PAPER_GESTURE_STATES.CAMERA_PAN) { const now = performance.now(); const dt = Math.max(8, now - (gesture.lastMoveTime || now)); const dx = event.clientX - gesture.lastMoveX; const dy = event.clientY - gesture.lastMoveY; cameraVelocity = { x: dx / dt * 16, y: dy / dt * 16 }; gesture.lastMoveTime = now; gesture.lastMoveX = event.clientX; gesture.lastMoveY = event.clientY; state.camera.x = gesture.startCamera.x + event.clientX - gesture.startX; state.camera.y = gesture.startCamera.y + event.clientY - gesture.startY; renderCamera(); }
      else if (gesture.objectId && gesture.moved && [PAPER_GESTURE_STATES.OBJECT_SELECTED, PAPER_GESTURE_STATES.OBJECT_LIFTED, PAPER_GESTURE_STATES.OBJECT_DRAG].includes(gesture.state)) { moveObject(event); setTrashActive(isOverTrash(event.clientX,event.clientY)); }
    }, { passive: false });

    function endPointer(event) {
      const finished = gesture; clearTimeout(finished?.holdTimer); pointers.delete(event.pointerId);
      if (!pointers.size) {
        const draggedObject = finished?.objectId && state.objects.find((item) => item.id === finished.objectId);
        if (draggedObject && [PAPER_GESTURE_STATES.OBJECT_DRAG, PAPER_GESTURE_STATES.OBJECT_LIFTED].includes(finished?.state) && isOverTrash(event.clientX,event.clientY)) { setTrashActive(false); setTrashVisible(false); discard(draggedObject); resetGesture(); return; }
        if (finished?.state === PAPER_GESTURE_STATES.OBJECT_SELECTED && !finished.moved && interactionMode === 'browse') { const element = objectAt(event.clientX, event.clientY); const object = element && state.objects.find((item) => item.id === element.dataset.id); if (object) onOpen?.(object); }
        if ([PAPER_GESTURE_STATES.OBJECT_DRAG, PAPER_GESTURE_STATES.OBJECT_TRANSFORM, PAPER_GESTURE_STATES.CAMERA_PAN].includes(finished?.state)) { store.scheduleSave(); onChange?.(); }
        if (finished?.state === PAPER_GESTURE_STATES.CAMERA_PAN) startInertia();
        setTrashActive(false); setTrashVisible(false); resetGesture();
      } else if (pointers.size === 1 && [PAPER_GESTURE_STATES.CAMERA_PINCH, PAPER_GESTURE_STATES.OBJECT_TRANSFORM].includes(finished?.state)) { const [point] = pointers.values(); gesture = { state: PAPER_GESTURE_STATES.CAMERA_PAN, startX: point.x, startY: point.y, lastMoveX: point.x, lastMoveY: point.y, lastMoveTime: performance.now(), startCamera: { ...state.camera }, moved: false }; }
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', () => { pointers.clear(); setTrashActive(false); setTrashVisible(false); gesture = { state: PAPER_GESTURE_STATES.GESTURE_CANCELLED }; resetGesture(); });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault(); event.stopImmediatePropagation(); const object = selectedObject();
      if (object && event.shiftKey) { remember(object); object.r = (object.r + event.deltaY * 0.28) % 360; renderObject(object); }
      else if (object && event.altKey) { remember(object); object.w = Math.max(90, Math.min(420, object.w * Math.exp(-event.deltaY * 0.001))); renderObject(object); }
      else if (event.ctrlKey || event.metaKey) zoomAt(event.clientX, event.clientY, event.deltaY < 0 ? 1.1 : 0.91);
      else { state.camera.x -= event.deltaX; state.camera.y -= event.deltaY; renderCamera(); }
      store.scheduleSave();
    }, { capture: true, passive: false });
    canvas.addEventListener('dblclick', (event) => { event.preventDefault(); event.stopImmediatePropagation(); const element = objectAt(event.clientX, event.clientY); if (!element) return; const object = state.objects.find((item) => item.id === element.dataset.id); select(element); zoomAt(event.clientX, event.clientY, 1.65); state.camera.x = -object.x * state.camera.zoom; state.camera.y = -object.y * state.camera.zoom; renderCamera(); store.scheduleSave(); onToast?.('приближено'); haptic('impact'); }, { capture: true });
    addEventListener('keydown', (event) => { if (event.target instanceof HTMLInput || event.target instanceof HTMLTextArea) return; if (event.key === '+' || event.key === '=') { event.preventDefault(); zoomBy(1.15); } else if (event.key === '-' || event.key === '_') { event.preventDefault(); zoomBy(0.87); } else if (event.key === '0') { event.preventDefault(); fit(); } });
    addEventListener('resize', renderCamera);
  }
  return { state, render, bind, fit, zoomBy, select, renderObject, screenToWorld, undo, setMode(next) { interactionMode = next; canvas.classList.toggle('edit-mode', next === 'edit'); } };
}
