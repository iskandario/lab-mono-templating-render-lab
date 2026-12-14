(()=>{
const InteractionState = Object.freeze({REST:'rest', TOUCHED:'touched', LIFTED:'lifted', MOVING:'moving', OPENING:'opening', DISCARDED:'discarded'});

class Material {
  constructor({name='paper', texture='paper', ink='#32106b', light={x:-.4,y:-.6}}={}) { this.name=name; this.texture=texture; this.ink=ink; this.light=light; }
  apply(node, state=InteractionState.REST) {
    node.dataset.material=this.name;
    node.dataset.interactionState=state;
    node.style.setProperty('--ink',this.ink);
    node.style.setProperty('--light-x',`${this.light.x * 100}%`);
    node.style.setProperty('--light-y',`${this.light.y * 100}%`);
  }
}

class PaperObject {
  constructor(data) { this.data=data; this.state=InteractionState.REST; this.node=null; }
  mount(node) { this.node=node; this.material=new Material(); this.material.apply(node,this.state); return node; }
  setState(state) { this.state=state; if(this.node) this.material.apply(this.node,state); }
  setTransform({x=this.data.x,y=this.data.y,scale=this.data.scale||1,rotation=this.data.rotation||0}) {
    Object.assign(this.data,{x,y,scale,rotation});
    if(this.node) this.node.style.transform=`translate3d(${x}px,${y}px,0) rotate(${rotation}deg) scale(${scale})`;
  }
}

class ContactShadow { static mount(node) { const shadow=document.createElement('span'); shadow.className='contact-shadow'; node.append(shadow); return shadow; } }

const paperMaterial = new Material({name:'papergram-paper'});

class MotionEngine {
  constructor() { this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches; }
  spring(node, transform, {duration=360}={}) {
    node.animate([{transform:node.style.transform},{transform}], {duration:this.reduced?1:duration,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});
  }
  press(node) { node.animate([{transform:'scale(1)'},{transform:'scale(.975)'},{transform:'scale(1)'}],{duration:this.reduced?1:180,easing:'ease-out'}); }
  crumple(node) { node.classList.add('is-crumpling'); node.addEventListener('animationend',()=>node.remove(),{once:true}); }
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const center=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});

class GestureEngine {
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
    this.surface.addEventListener('gesturestart',e=>{e.preventDefault();this.nativeScale=1;this.nativeGesture=true;},{passive:false});
    this.surface.addEventListener('gesturechange',e=>{
      e.preventDefault();
      const scale=Number.isFinite(e.scale)&&e.scale>0?e.scale:1;
      // Touch pointers already own their transform. Native GestureEvent is the
      // trackpad path, not a second transform for those same two fingers.
      if(this.pointers.size<2)this.onCamera('pinch',{scale:scale/(this.nativeScale||1),dx:0,dy:0,center:{x:e.clientX,y:e.clientY}});
      this.nativeScale=scale;
    },{passive:false});
    this.surface.addEventListener('gestureend',e=>{e.preventDefault();this.nativeGesture=false;this.nativeScale=1;},{passive:false});
  }
  down(e){
    const target=e.target.closest('[data-paper-id]');
    this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,target});
    this.surface.setPointerCapture?.(e.pointerId);
    if(this.pointers.size===1){
      this.start={x:e.clientX,y:e.clientY,moved:false};
      this.active=target?{kind:'object',id:target.dataset.paperId,node:target}:{kind:'camera'};
      if(target)this.onObject('start',this.active,e);
    } else if(this.pointers.size===2){
      const [a,b]=[...this.pointers.values()];
      const samePaper=a.target&&b.target&&a.target===b.target;
      if(!samePaper&&this.active?.id)this.onRelease(this.active,{...e,type:'pointercancel'});
      this.start=null;
      this.active=samePaper?{kind:'object-pinch',id:a.target.dataset.paperId,node:a.target}:{kind:'camera-pinch'};
      this.pinch={center:center(a,b),distance:distance(a,b),angle:angle(a,b)};
    }
    e.preventDefault();
  }
  move(e){
    const p=this.pointers.get(e.pointerId); if(!p)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y; p.x=e.clientX; p.y=e.clientY;
    if(this.start&&Math.hypot(e.clientX-this.start.x,e.clientY-this.start.y)>=8)this.start.moved=true;
    if(this.pinch&&this.pinch.distance<1&&this.pointers.size>=2){
      const [a,b]=[...this.pointers.values()];
      this.pinch={center:center(a,b),distance:distance(a,b),angle:angle(a,b)};
      return;
    }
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
    const was=this.active, isTap=e.type!=='pointercancel'&&this.start&&!this.start.moved&&Math.hypot(e.clientX-this.start.x,e.clientY-this.start.y)<8;
    this.pointers.delete(e.pointerId);
    if(this.pointers.size>=2){
      const [a,b]=[...this.pointers.values()];
      this.pinch={center:center(a,b),distance:distance(a,b),angle:angle(a,b)};
      return;
    }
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
    if(this.nativeGesture)return;
    if(e.shiftKey){this.onObject('rotate',null,e.deltaY);return;}
    if(e.altKey){this.onObject('scale',null,e.deltaY);return;}
    const zooming=e.ctrlKey||e.metaKey;
    if(this.wheelQueue&&this.wheelQueue.kind!==(zooming?'zoom':'pan'))this.flushWheel();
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
      this.wheelFrame=0;this.flushWheel();
    });
  }
  flushWheel(){
    const queued=this.wheelQueue;this.wheelQueue=null;
    if(!queued)return;
    if(queued.kind==='zoom')this.onCamera('zoom',{delta:queued.delta*.72,x:queued.x,y:queued.y});
    else this.onCamera('pan',-queued.dx||0,-queued.dy||0);
  }
}

class SocialArchitecture {
  constructor({toast,telegram=null}) { this.toast=toast; this.telegram=telegram; }
  async share(room='my-paper-room') {
    const url=new URL(location.href); url.searchParams.set('room',room);
    try { if(this.telegram?.share(url.toString(),'бумажная комната')) return; if(navigator.share){await navigator.share({title:'Papergram room',text:'бумажная комната',url:url.toString()});} else {await navigator.clipboard?.writeText(url.toString());this.toast('ссылка скопирована');} } catch {}
  }
}

function createTelegramCompat(){
  let tg=window.Telegram?.WebApp||null;
  const root=document.documentElement;
  const applyViewport=()=>{
    const height=tg?.viewportStableHeight||tg?.viewportHeight||window.innerHeight;
    if(height) root.style.setProperty('--tg-viewport-height',`${height}px`);
  };
  const applyTheme=()=>{
    const params=tg?.themeParams||{};
    if(params.bg_color) root.style.setProperty('--paper',params.bg_color);
  };

  const connect=()=>{
    tg=window.Telegram?.WebApp||null;
    if(!tg)return;
    try{
      tg.ready();
      window.papergramMark?.('telegram-ready');
      tg.expand();
      tg.setHeaderColor?.('#eee9dd');
      tg.setBackgroundColor?.('#eee9dd');
      tg.disableVerticalSwipes?.();
      applyTheme();
      applyViewport();
      tg.onEvent?.('themeChanged',applyTheme);
      tg.onEvent?.('viewportChanged',applyViewport);
    }catch{}
  };

  connect();
  window.addEventListener('papergram:telegram-ready',connect,{once:true});
  window.addEventListener('resize',applyViewport,{passive:true});
  applyViewport();

  return {
    isTelegram:Boolean(tg),
    webApp:tg,
    haptic(type='selection'){
      try{tg?.HapticFeedback?.impactOccurred(type==='notification'?'medium':'light')}catch{}
    },
    share(url,text){
      try{
        const shareUrl=`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
        if(tg?.openTelegramLink){tg.openTelegramLink(shareUrl);return true;}
        window.open(shareUrl,'_blank','noopener,noreferrer');
        return true;
      }catch{return false}
    }
  };
}

function updateCamera(camera,kind,payload,viewport){
  if(kind==='pan')return {...camera,x:camera.x+payload.dx,y:camera.y+payload.dy};
  const scale=kind==='zoom'?Math.exp(-payload.delta*.008):payload.scale;
  const zoom=Math.max(.15,Math.min(5,camera.zoom*scale));
  const ratio=zoom/camera.zoom;
  const point=kind==='zoom'?payload:payload.center;
  const dx=kind==='pinch'?payload.dx:0,dy=kind==='pinch'?payload.dy:0;
  const ax=point.x-viewport.width/2,ay=point.y-viewport.height/2;
  return {zoom,x:ax-(ax-dx-camera.x)*ratio,y:ay-(ay-dy-camera.y)*ratio};
}


const $=s=>document.querySelector(s), stage=$('#paperStage'), surface=$('#surface'), tray=$('#tray'), input=$('#photoInput'), toastEl=$('#toast'), drawer=$('#drawer'), detailImage=$('#detailImage');
const KEY='papergram-v2-room';
const telegram=createTelegramCompat();
const scans=Array.from({length:18},(_,i)=>({preview:`assets/papergram/thumbs/Скан ${42+i}.webp`,full:`assets/papergram/Скан ${42+i}.jpg`}));
const seed=scans.map(({preview,full},i)=>({id:`paper-${i}`,src:preview,fullSrc:full,x:(i%6-2.5)*190,y:(Math.floor(i/6)-1)*190,scale:.72+(i%3)*.05,rotation:[-4,2,3,-2,1,-3][i%6]}));
const saved=(()=>{try{return JSON.parse(localStorage.getItem(KEY))}catch{return null}})();
const migrateObject=object=>{
  if(!object?.src)return object;
  const match=object.src.match(/Скан (\d+)\.jpg/);
  if(!match)return object;
  const index=Number(match[1])-42;
  return {...object,src:scans[index]?.preview||object.src,fullSrc:object.fullSrc||object.src};
};
const restored=Array.isArray(saved?.objects)?saved.objects.filter(item=>item&&typeof item.id==='string'&&typeof item.src==='string').map(item=>({...migrateObject(item),x:Number.isFinite(item.x)?item.x:0,y:Number.isFinite(item.y)?item.y:0,scale:Number.isFinite(item.scale)?Math.max(.28,Math.min(2.2,item.scale)):.8,rotation:Number.isFinite(item.rotation)?item.rotation:0})):structuredClone(seed);
const savedCamera=saved?.camera;
const cameraRestored=savedCamera&&[savedCamera.x,savedCamera.y,savedCamera.zoom].every(Number.isFinite)&&savedCamera.zoom>0?{x:savedCamera.x,y:savedCamera.y,zoom:Math.max(.15,Math.min(5,savedCamera.zoom))}:{x:0,y:0,zoom:.82};
const state={camera:cameraRestored,objects:restored,selected:null};
const motion=new MotionEngine();
const social=new SocialArchitecture({toast,telegram});
const objects=new Map();
function toast(text){toastEl.textContent=text;toastEl.classList.add('is-visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>toastEl.classList.remove('is-visible'),1700)}
function saveRoom(){try{localStorage.setItem(KEY,JSON.stringify({camera:state.camera,objects:state.objects}))}catch{}}
function persist(){clearTimeout(persist.timer);persist.timer=setTimeout(saveRoom,350)}
window.addEventListener('pagehide',saveRoom);
function worldTransform(){stage.style.transform=`translate3d(${state.camera.x}px,${state.camera.y}px,0) scale(${state.camera.zoom})`}
function renderObject(data){let node=objects.get(data.id)?.node;if(!node){node=document.createElement('article');node.className='paper-object';node.dataset.paperId=data.id;node.innerHTML='<span class="paper-ink"></span><span class="paper-caption"></span>';ContactShadow.mount(node);stage.append(node);const paper=new PaperObject(data);paper.mount(node);objects.set(data.id,{data,paper,node});node.addEventListener('dblclick',()=>open(data));}
  const item=objects.get(data.id); item.paper.setTransform(data); node.classList.toggle('is-selected',state.selected===data.id); node.querySelector('.paper-caption').textContent=data.title||'бумага';
  node.style.backgroundImage=`url("${data.src}")`; node.style.setProperty('--paper-angle',`${data.rotation}deg`); item.paper.setState(state.selected===data.id?InteractionState.LIFTED:InteractionState.REST);
}
function render(){worldTransform();state.objects.forEach(renderObject);}
function select(id){state.selected=id;telegram.haptic('selection');render();}
function open(data){detailImage.src=data.fullSrc||data.src;drawer.hidden=false;requestAnimationFrame(()=>drawer.classList.add('is-open'));select(data.id);}
function close(){drawer.classList.remove('is-open');setTimeout(()=>{drawer.hidden=true},360);}
function camera(kind,payload){
  const rect=surface.getBoundingClientRect();
  const input=kind==='pan'?{dx:payload,dy:arguments[2]}:payload;
  state.camera=updateCamera(state.camera,kind,input,rect);
  worldTransform();persist();
}
function object(kind,active,a,b){const id=active?.id||state.selected;if(!id)return;const item=objects.get(id);if(!item)return;const d=item.data;
  if(kind==='start')select(id);
  if(kind==='move'){d.x+=a/state.camera.zoom;d.y+=b/state.camera.zoom;item.paper.setState(InteractionState.MOVING);item.paper.setTransform(d)}
  if(kind==='transform'){d.x+=a.dx/state.camera.zoom;d.y+=a.dy/state.camera.zoom;d.scale=Math.min(2.2,Math.max(.28,d.scale*a.scale));d.rotation+=(a.rotation*180/Math.PI);item.paper.setTransform(d)}
  if(kind==='rotate')d.rotation+=(a>0?-2:2);
  if(kind==='scale')d.scale=Math.min(2.2,Math.max(.28,d.scale*(a>0?.97:1.03)));
  if(kind==='rotate'||kind==='scale')item.paper.setTransform(d); persist();
}
function release(active,e){tray.classList.remove('is-active');const item=objects.get(active.id);if(!item)return;item.paper.setState(InteractionState.REST);const r=tray.getBoundingClientRect();if(e.type!=='pointercancel'&&e.clientX>r.left&&e.clientX<r.right&&e.clientY>r.top&&e.clientY<r.bottom){motion.crumple(item.node);state.objects=state.objects.filter(x=>x.id!==active.id);objects.delete(active.id);state.selected=null;toast('бумага убрана');}persist();render();}
new GestureEngine({surface,onCamera:camera,onObject:(kind,active,a,b)=>{if(kind==='start')tray.classList.add('is-active');object(kind,active,a,b)},onRelease:release,onTap:(e,active)=>{if(active?.kind==='object'){const item=objects.get(active.id);if(item)open(item.data)}else if(e.target===surface){select(null)}}});
$('#add').addEventListener('click',()=>input.click()); input.addEventListener('change',async()=>{const file=input.files?.[0];if(!file)return;const src=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(file)});const data={id:`paper-${Date.now()}`,src,fullSrc:src,x:0,y:0,scale:.8,rotation:-2,title:'новый лист'};state.objects.push(data);renderObject(data);select(data.id);persist();toast('лист на столе');input.value='' });
$('#share').addEventListener('click',()=>social.share()); $('#closeDrawer').addEventListener('click',close); $('#drawer').addEventListener('click',e=>{if(e.target===drawer)close()});
window.addEventListener('keydown',e=>{if(e.key==='0'){state.camera={x:0,y:0,zoom:.82};render();persist()} if((e.key==='+'||e.key==='=')&&!e.metaKey&&!e.ctrlKey){camera('zoom',{delta:-120,x:innerWidth/2,y:innerHeight/2})} if(e.key==='-'&&!e.metaKey&&!e.ctrlKey){camera('zoom',{delta:120,x:innerWidth/2,y:innerHeight/2})}});
window.addEventListener('resize',worldTransform); render();
window.papergramMark?.('scene-created');
requestAnimationFrame(()=>requestAnimationFrame(()=>window.papergramMark?.('scene-painted')));

})();