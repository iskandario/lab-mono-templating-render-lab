import {createTelegramAdapter} from './telegram.js';
import {createPaperStore} from './paper-store.js';
import {createPaperCanvas} from './paper-canvas.js';

const app=document.getElementById('app'),canvasEl=document.getElementById('canvas'),world=document.getElementById('world'),input=document.getElementById('photoInput'),toastEl=document.getElementById('toast'),status=document.getElementById('status'),modal=document.getElementById('paperModal'),modalImage=document.getElementById('paperModalImage'),modalTitle=document.getElementById('paperModalTitle'),trashZone=document.getElementById('trashZone');
let toastTimer;
function toast(text){toastEl.textContent=text;toastEl.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.classList.remove('show'),1600)}
function fileToDataUrl(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file)})}

const telegram=createTelegramAdapter({onThemeChange:theme=>{document.documentElement.style.setProperty('--ink',theme.text_color||'#221c2a')}});
telegram.init();
const store=createPaperStore(telegram);
let paper;
async function bootstrap(){
  await store.hydrate();
  paper=createPaperCanvas({canvas:canvasEl,world,status,trashZone,store,onToast:toast,haptic:telegram.haptic,onOpen:openPaper,onSelect:object=>{app.classList.toggle('has-selection',Boolean(object));}});
  paper.bind();paper.render();
  function openPaper(object){
    modalImage.src=object.src;modalImage.dataset.paperId=object.id;modalTitle.textContent=object.title||'момент';modal.hidden=false;telegram.haptic('selection');
  }
  function closePaper(){modal.hidden=true;modalImage.removeAttribute('src')}
  async function addPaper(file){
    if(!file)return;
    const src=await fileToDataUrl(file); const p=paper.screenToWorld(innerWidth/2,innerHeight/2),o={id:`photo-${Date.now()}`,src,x:p.x,y:p.y,w:190,r:-2};
    o.arriving=true;store.get().objects.push(o);paper.renderObject(o);paper.select(document.querySelector(`[data-id="${o.id}"]`));store.scheduleSave();telegram.haptic('notification');toast('бумага появилась');input.value='';
  }
  input.addEventListener('change',()=>addPaper(input.files?.[0]).catch(()=>toast('не удалось сохранить бумагу')));
  document.getElementById('addPaper').addEventListener('click',()=>{telegram.haptic('selection');input.click()});
  document.getElementById('fitPaper').addEventListener('click',()=>{paper.fit();toast('весь мир перед глазами')});
  document.getElementById('zoomOut').addEventListener('click',()=>paper.zoomBy(.82));
  document.getElementById('zoomIn').addEventListener('click',()=>paper.zoomBy(1.22));
  document.getElementById('fullPaper').addEventListener('click',()=>telegram.fullscreen());
  async function sharePaperObject(object){
    telegram.haptic('selection');
    if(object?.preparedMessageId){
      toast('выбери чат');
      const sent=await telegram.sharePreparedMessage(object.preparedMessageId);
      toast(sent?'бумажка отправлена':'отправка отменена');
      return sent;
    }
    const url=new URL(location.href);if(object?.id)url.searchParams.set('paper',object.id);
    const prepared=await telegram.prepareShare(object?.id||'world',url.toString());
    if(prepared?.id){
      toast('выбери чат');
      const sent=await telegram.sharePreparedMessage(prepared.id);
      toast(sent?'бумажка отправлена':'отправка отменена');
      return sent;
    }
    telegram.shareLink(url.toString(),'бумажка из papergram');
    toast('выбери чат');
    return true;
  }
  document.getElementById('sharePaper').addEventListener('click',()=>sharePaperObject({id:'world'}));
  document.getElementById('paperModalClose').addEventListener('click',closePaper);
  document.getElementById('paperModal').addEventListener('click',e=>{if(e.target===modal)closePaper()});
  document.getElementById('paperModalShare').addEventListener('click',()=>{const id=modalImage.dataset.paperId;const object=store.get().objects.find(item=>item.id===id);sharePaperObject(object)});
  document.getElementById('editPaper').addEventListener('click',e=>{const active=!app.classList.contains('is-editing');app.classList.toggle('is-editing',active);e.currentTarget.setAttribute('aria-pressed',String(active));e.currentTarget.querySelector('.label').textContent=active?'готово':'двигать';paper.setMode(active?'edit':'browse');toast(active?'перетаскивай бумагу':'режим просмотра');telegram.haptic('selection')});
  const menu=document.getElementById('paperMenu'),menuButton=document.getElementById('settingsPaper');
  const closeMenu=()=>{menu.hidden=true;menuButton.setAttribute('aria-expanded','false')};
  menuButton.onclick=event=>{event.preventDefault();event.stopPropagation();const open=menu.hasAttribute('hidden');if(open)menu.removeAttribute('hidden');else menu.setAttribute('hidden','');menuButton.setAttribute('aria-expanded',String(open));telegram.haptic('selection')};
  canvasEl.addEventListener('pointerdown',closeMenu,{capture:true});
  ['fullPaper','sharePaper','editPaper'].forEach(id=>document.getElementById(id).addEventListener('click',closeMenu,{capture:true}));
}
bootstrap().catch(error=>console.error('Papergram bootstrap failed',error));
