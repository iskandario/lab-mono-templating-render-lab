/**
 * Papergram's physical vocabulary. These objects are deliberately small: the
 * browser still renders DOM, but every rendered thing has one shared material
 * contract instead of inventing new CSS physics per screen.
 */
export const InteractionState = Object.freeze({ REST: 'rest', TOUCHED: 'touched', LIFTED: 'lifted', MOVING: 'moving', OPENING: 'opening', DISCARDED: 'discarded' });

export class Material {
  constructor({ name, density = 1, thickness = 1, ink = '#43117b', surface = 'paper' } = {}) { Object.assign(this, { name, density, thickness, ink, surface }); }
}
export class Surface { constructor({ texture = 'paper-scan', lightResponse = 'soft', friction = .92 } = {}) { Object.assign(this, { texture, lightResponse, friction }); } }
export class Edge { constructor({ softness = .12, tint = 'rgba(34,28,42,.18)' } = {}) { Object.assign(this, { softness, tint }); } }
export class ContactShadow { constructor({ rest = '0 10px 24px rgba(34,24,17,.14)', lifted = '0 22px 40px rgba(34,24,17,.28)' } = {}) { Object.assign(this, { rest, lifted }); } }
export class LightSource { constructor({ direction = 'top-left', warmth = .08 } = {}) { Object.assign(this, { direction, warmth }); } }
export class InkLayer { constructor({ color = '#43117b', printDensity = .86 } = {}) { Object.assign(this, { color, printDensity }); } }

export class SpatialTransform {
  constructor(model = {}) { this.model = model; }
  get x() { return this.model.x || 0; } set x(value) { this.model.x = value; }
  get y() { return this.model.y || 0; } set y(value) { this.model.y = value; }
  get scale() { return this.model.w || 0; } set scale(value) { this.model.w = value; }
  get rotation() { return this.model.r || 0; } set rotation(value) { this.model.r = value; }
}

export class PhysicalObject {
  constructor(model, { material, surface, edge, shadow, light, ink } = {}) {
    this.model = model; this.material = material || new Material(); this.surface = surface || new Surface(); this.edge = edge || new Edge(); this.shadow = shadow || new ContactShadow(); this.light = light || new LightSource(); this.ink = ink || new InkLayer(); this.transform = new SpatialTransform(model); this.state = InteractionState.REST;
  }
  setState(state) { this.state = state; return this; }
}

export class PaperObject extends PhysicalObject {
  constructor(model) { super(model, { material: new Material({ name: 'paper', density: .72, thickness: .8 }), surface: new Surface(), edge: new Edge({ softness: .18 }), shadow: new ContactShadow(), ink: new InkLayer() }); }
}

export class Gesture { constructor(type, input = {}) { this.type = type; Object.assign(this, input); } }
export class PhysicalTransition { constructor(name, { duration = 240, easing = 'cubic-bezier(.2,.8,.25,1)' } = {}) { Object.assign(this, { name, duration, easing }); } }
export class Container extends PhysicalObject { constructor(model, options = {}) { super(model, options); this.children = []; } add(child) { this.children.push(child); return child; } }
export class SpatialNavigation { constructor(camera) { this.camera = camera; } pan(x, y) { this.camera.x += x; this.camera.y += y; } }
export class HapticFeedback { constructor(adapter) { this.adapter = adapter; } tap() { this.adapter?.('selection'); } lift() { this.adapter?.('impact'); } settle() { this.adapter?.('notification'); } }

export const paperMaterialSystem = Object.freeze({
  paper: new Material({ name: 'paper', density: .72, thickness: .8 }),
  ink: new InkLayer(),
  surface: new Surface(),
  rest: new PhysicalTransition('rest', { duration: 180 }),
  lift: new PhysicalTransition('lift', { duration: 220 }),
  settle: new PhysicalTransition('settle', { duration: 360 }),
  discard: new PhysicalTransition('discard', { duration: 720 })
});
