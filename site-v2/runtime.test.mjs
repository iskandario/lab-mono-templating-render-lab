import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
function node(){return {style:{setProperty(){}},dataset:{},children:[],events:{},classList:{add(){},remove(){},toggle(){}},append(child){this.children.push(child)},querySelector(){return node()},addEventListener(name,fn){this.events[name]=fn},getBoundingClientRect(){return {width:1000,height:800,left:0,top:0,right:1000,bottom:800}}};}
const nodes=new Map();
const get=selector=>{if(!nodes.has(selector))nodes.set(selector,node());return nodes.get(selector)};
const frames=[];let writes=0,ready=0;
const windowEvents={};
const context={console,URL,Map,Math,JSON,Date,structuredClone,setTimeout,clearTimeout,innerWidth:1000,innerHeight:800,
 document:{querySelector:get,documentElement:node(),createElement:node},
 localStorage:{getItem(){return null},setItem(){writes++}},
 matchMedia(){return {matches:false}},requestAnimationFrame(fn){frames.push(fn);return frames.length},
 window:{innerHeight:800,addEventListener(name,fn){windowEvents[name]=fn},Telegram:{WebApp:{ready(){ready++},expand(){},onEvent(){}}}}};
vm.runInNewContext(readFileSync(new URL('./js/runtime.js',import.meta.url),'utf8'),context);
assert.equal(ready,1,'runtime must signal Telegram readiness');
assert.equal(get('#paperStage').children.length,18,'room must create all papers');
assert.equal(writes,0,'startup must not rewrite persisted user data');
const surface=get('#surface');
surface.events.wheel({preventDefault(){},deltaX:30,deltaY:-20,deltaMode:0,ctrlKey:false,metaKey:false});
while(frames.length)frames.shift()();
assert.match(get('#paperStage').style.transform,/translate3d\(-30px,20px,0\)/,'trackpad pan maps directly to screen pixels');
assert.equal(writes,0,'gesture must not synchronously serialize the room');
const zoomBefore=Number(get('#paperStage').style.transform.match(/scale\(([^)]+)\)/)[1]);
windowEvents.keydown({key:'+'});
const zoomAfter=Number(get('#paperStage').style.transform.match(/scale\(([^)]+)\)/)[1]);
assert.ok(zoomAfter/zoomBefore>1.15&&zoomAfter/zoomBefore<1.25,'keyboard zoom must use a small predictable increment');
windowEvents.keydown({key:'-'});
assert.ok(Math.abs(Number(get('#paperStage').style.transform.match(/scale\(([^)]+)\)/)[1])-zoomBefore)<1e-8,'opposite keyboard zoom must undo the increment');
console.log('PASS: bundled startup, Telegram ready, 18 papers, direct trackpad pan, no synchronous storage');
for(const [label,raw,count] of [
  ['invalid JSON','{',18],
  ['wrong collection type',JSON.stringify({objects:'not-an-array'}),18],
  ['empty room',JSON.stringify({objects:[]}),0],
  ['bad collection entries',JSON.stringify({objects:[null,{id:'bad'},{id:'valid',src:'data:image/png;base64,abc',x:'invalid',y:null}]}),1],
]){
  const roomNodes=new Map();let isReady=false;
  const roomGet=selector=>{if(!roomNodes.has(selector))roomNodes.set(selector,node());return roomNodes.get(selector)};
  const isolated={...context,document:{...context.document,querySelector:roomGet},
    localStorage:{getItem(){assert.ok(isReady,'Telegram ready must precede storage parsing');return raw},setItem(){throw new Error('test must never rewrite room')}},
    requestAnimationFrame(){return 1},window:{innerHeight:800,addEventListener(){},Telegram:{WebApp:{ready(){isReady=true},expand(){},onEvent(){}}}}};
  vm.runInNewContext(readFileSync(new URL('./js/runtime.js',import.meta.url),'utf8'),isolated);
  assert.equal(roomGet('#paperStage').children.length,count,label);
}
console.log('PASS: storage corruption, wrong schema, intentional empty room and partial malformed data do not block startup');
