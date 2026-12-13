import {InteractionState,PaperObject,ContactShadow} from './material-engine.js';
import {MotionEngine} from './motion-engine.js';
import {GestureEngine} from './gesture-engine.js';
import {SocialArchitecture} from './social-architecture.js';
import {createTelegramCompat} from './telegram-compat.js?v=3';

const $=s=>document.querySelector(s), stage=$('#paperStage'), surface=$('#surface'), tray=$('#tray'), input=$('#photoInput'), toastEl=$('#toast'), drawer=$('#drawer'), detailImage=$('#detailImage');
const KEY='papergram-v2-room';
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
const state={camera:{x:0,y:0,zoom:.82},objects:(saved?.objects?.length?saved.objects.map(migrateObject):structuredClone(seed)),selected:null};
const motion=new MotionEngine();
const telegram=createTelegramCompat();
const social=new SocialArchitecture({toast,telegram});
const objects=new Map();
function toast(text){toastEl.textContent=text;toastEl.classList.add('is-visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>toastEl.classList.remove('is-visible'),1700)}
function persist(){localStorage.setItem(KEY,JSON.stringify({camera:state.camera,objects:state.objects}))}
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
  if(kind==='pan'){state.camera.x+=payload/state.camera.zoom;state.camera.y+=arguments[2]/state.camera.zoom}
  if(kind==='zoom'){
    const old=state.camera.zoom, next=Math.min(2.8,Math.max(.28,old*Math.exp(-payload.delta*.0015))), ratio=next/old;
    state.camera.x+=(1-ratio)*(payload.x-innerWidth/2-state.camera.x); state.camera.y+=(1-ratio)*(payload.y-innerHeight/2-state.camera.y); state.camera.zoom=next;
  }
  if(kind==='pinch'){
    const old=state.camera.zoom,next=Math.min(2.8,Math.max(.28,old*payload.scale)),ratio=next/old;
    state.camera.x+=(1-ratio)*(payload.center.x-innerWidth/2-state.camera.x)+payload.dx/old;
    state.camera.y+=(1-ratio)*(payload.center.y-innerHeight/2-state.camera.y)+payload.dy/old; state.camera.zoom=next;
  }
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
function release(active,e){tray.classList.remove('is-active');const item=objects.get(active.id);if(!item)return;item.paper.setState(InteractionState.REST);const r=tray.getBoundingClientRect();if(e.clientX>r.left&&e.clientX<r.right&&e.clientY>r.top&&e.clientY<r.bottom){motion.crumple(item.node);state.objects=state.objects.filter(x=>x.id!==active.id);objects.delete(active.id);state.selected=null;toast('бумага убрана');}persist();render();}
new GestureEngine({surface,onCamera:camera,onObject:(kind,active,a,b)=>{if(kind==='start')tray.classList.add('is-active');object(kind,active,a,b)},onRelease:release,onTap:(e,active)=>{if(active?.kind==='object'){const item=objects.get(active.id);if(item)open(item.data)}else if(e.target===surface){select(null)}}});
$('#add').addEventListener('click',()=>input.click()); input.addEventListener('change',async()=>{const file=input.files?.[0];if(!file)return;const src=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(file)});const data={id:`paper-${Date.now()}`,src,fullSrc:src,x:0,y:0,scale:.8,rotation:-2,title:'новый лист'};state.objects.push(data);renderObject(data);select(data.id);persist();toast('лист на столе');input.value='' });
$('#share').addEventListener('click',()=>social.share()); $('#closeDrawer').addEventListener('click',close); $('#drawer').addEventListener('click',e=>{if(e.target===drawer)close()});
window.addEventListener('keydown',e=>{if(e.key==='0'){state.camera={x:0,y:0,zoom:.82};render();persist()} if((e.key==='+'||e.key==='=')&&!e.metaKey&&!e.ctrlKey){camera('zoom',{delta:-120,x:innerWidth/2,y:innerHeight/2})} if(e.key==='-'&&!e.metaKey&&!e.ctrlKey){camera('zoom',{delta:120,x:innerWidth/2,y:innerHeight/2})}});
window.addEventListener('resize',worldTransform); render();
