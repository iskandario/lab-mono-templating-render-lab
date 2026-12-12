export class MotionEngine {
  constructor() { this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches; }
  spring(node, transform, {duration=360}={}) {
    node.animate([{transform:node.style.transform},{transform}], {duration:this.reduced?1:duration,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});
  }
  press(node) { node.animate([{transform:'scale(1)'},{transform:'scale(.975)'},{transform:'scale(1)'}],{duration:this.reduced?1:180,easing:'ease-out'}); }
  crumple(node) { node.classList.add('is-crumpling'); node.addEventListener('animationend',()=>node.remove(),{once:true}); }
}
