const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const center=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});

export class GestureEngine {
  constructor({surface,onCamera,onObject,onRelease,onTap}) {
    this.surface=surface; this.onCamera=onCamera; this.onObject=onObject; this.onRelease=onRelease; this.onTap=onTap;
    this.pointers=new Map(); this.active=null; this.start=null; this.pinch=null; this.wheelFrame=0; this.wheelQueue=null; this.bind();
  }
  bind(){
    this.surface.addEventListener('pointerdown',e=>this.down(e));
    this.surface.addEventListener('pointermove',e=>this.move(e));
    this.surface.addEventListener('pointerup',e=>this.up(e));
    this.surface.addEventListener('pointercancel',e=>this.up(e));
    this.surface.addEventListener('wheel',e=>this.wheel(e),{passive:false});
  }
  down(e){
    const target=e.target.closest('[data-paper-id]');
    this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,target});
    this.surface.setPointerCapture?.(e.pointerId);
    if(this.pointers.size===1){
      this.start={x:e.clientX,y:e.clientY};
      this.active=target?{kind:'object',id:target.dataset.paperId,node:target}:{kind:'camera'};
      if(target)this.onObject('start',this.active,e);
    } else if(this.pointers.size===2){
      const [a,b]=[...this.pointers.values()];
      const samePaper=a.target&&b.target&&a.target===b.target;
      this.active=samePaper?{kind:'object-pinch',id:a.target.dataset.paperId,node:a.target}:{kind:'camera-pinch'};
      this.pinch={center:center(a,b),distance:distance(a,b),angle:angle(a,b)};
    }
    e.preventDefault();
  }
  move(e){
    const p=this.pointers.get(e.pointerId); if(!p)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y; p.x=e.clientX; p.y=e.clientY;
    if(this.active?.kind==='camera')this.onCamera('pan',dx,dy);
    else if(this.active?.kind==='object')this.onObject('move',this.active,dx,dy,e);
    else if(this.active?.kind==='camera-pinch'&&this.pointers.size>=2){
      const [a,b]=[...this.pointers.values()], nextCenter=center(a,b), nextDistance=distance(a,b), nextAngle=angle(a,b);
      this.onCamera('pinch',{dx:nextCenter.x-this.pinch.center.x,dy:nextCenter.y-this.pinch.center.y,scale:nextDistance/this.pinch.distance,rotation:nextAngle-this.pinch.angle,center:nextCenter});
      this.pinch={center:nextCenter,distance:nextDistance,angle:nextAngle};
    } else if(this.active?.kind==='object-pinch'&&this.pointers.size>=2){
      const [a,b]=[...this.pointers.values()], nextCenter=center(a,b), nextDistance=distance(a,b), nextAngle=angle(a,b);
      this.onObject('transform',this.active,{dx:nextCenter.x-this.pinch.center.x,dy:nextCenter.y-this.pinch.center.y,scale:nextDistance/this.pinch.distance,rotation:nextAngle-this.pinch.angle});
      this.pinch={center:nextCenter,distance:nextDistance,angle:nextAngle};
    }
    e.preventDefault();
  }
  up(e){
    const was=this.active, isTap=this.start&&Math.hypot(e.clientX-this.start.x,e.clientY-this.start.y)<8;
    this.pointers.delete(e.pointerId);
    if(this.pointers.size===1){
      const remaining=[...this.pointers.values()][0];
      this.start=null;this.pinch=null;
      this.active=was?.id?{...was,kind:'object'}:{kind:'camera'};
      return;
    }
    if(this.pointers.size===0){
      if(isTap)this.onTap?.(e,was);
      if(was?.kind==='object'||was?.kind==='object-pinch')this.onRelease(was,e);
      this.active=null; this.pinch=null; this.start=null;
    }
  }
  wheel(e){
    e.preventDefault();
    if(e.shiftKey){this.onObject('rotate',null,e.deltaY);return;}
    if(e.altKey){this.onObject('scale',null,e.deltaY);return;}
    const zooming=e.ctrlKey||e.metaKey;
    const unit=e.deltaMode===1?16:e.deltaMode===2?window.innerHeight:1;
    const dx=Math.max(-120,Math.min(120,e.deltaX*unit));
    const dy=Math.max(-120,Math.min(120,e.deltaY*unit));
    if(zooming){
      this.wheelQueue={kind:'zoom',delta:(this.wheelQueue?.kind==='zoom'?this.wheelQueue.delta:0)+dy,x:e.clientX,y:e.clientY};
    }else{
      this.wheelQueue={kind:'pan',dx:(this.wheelQueue?.kind==='pan'?this.wheelQueue.dx:0)+dx,dy:(this.wheelQueue?.kind==='pan'?this.wheelQueue.dy:0)+dy};
    }
    if(this.wheelFrame)return;
    this.wheelFrame=requestAnimationFrame(()=>{
      const queued=this.wheelQueue; this.wheelQueue=null; this.wheelFrame=0;
      if(!queued)return;
      if(queued.kind==='zoom')this.onCamera('zoom',{delta:queued.delta*.72,x:queued.x,y:queued.y});
      else this.onCamera('pan',-queued.dx,-queued.dy);
    });
  }
}
