import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const load=async file=>import('data:text/javascript;base64,'+readFileSync(new URL(file,import.meta.url)).toString('base64'));
const {GestureEngine}=await load('./js/gesture-engine.js');
const {updateCamera}=await load('./js/camera-geometry.js');

// Exercise the real bindings, not engine methods. This deliberately models
// neither browser hit testing/capture retargeting nor physical trackpad input.
function fixture(t){
  const listeners=new Map(), frames=new Map(), camera=[], object=[], releases=[], taps=[];
  let frameId=0;
  const surface={
    closest:()=>null,
    addEventListener(type,fn){const list=listeners.get(type)||[];list.push(fn);listeners.set(type,list);},
    setPointerCapture(){},
  };
  const oldRAF=Object.getOwnPropertyDescriptor(globalThis,'requestAnimationFrame');
  const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
  globalThis.requestAnimationFrame=fn=>{frames.set(++frameId,fn);return frameId;};
  globalThis.window={innerHeight:800};
  t.after(()=>{
    for(const [key,descriptor] of [['requestAnimationFrame',oldRAF],['window',oldWindow]]){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
    }
  });
  const engine=new GestureEngine({surface,
    onCamera:(...args)=>camera.push(args),onObject:(...args)=>object.push(args),
    onRelease:(...args)=>releases.push(args),onTap:(...args)=>taps.push(args),
  });
  function emit(type,overrides={}){
    const e={type,target:surface,pointerId:1,pointerType:'touch',clientX:100,clientY:100,
      deltaX:0,deltaY:0,deltaMode:0,ctrlKey:false,metaKey:false,shiftKey:false,altKey:false,
      defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...overrides};
    for(const fn of listeners.get(type)||[])fn(e);
    return e;
  }
  return {engine,camera,object,releases,taps,emit,frames,
    flush(){const pending=[...frames.values()];frames.clear();for(const fn of pending)fn(0);},
  };
}
function paper(id='p1'){
  const node={dataset:{paperId:id},closest(){return node;}};
  return node;
}
function idle(f){assert.equal(f.engine.pointers.size,0);assert.equal(f.engine.active,null);}

// Known defects execute assertions against the desired behavior. Remove TODO
// when the integration owner fixes runtime; these are not skipped tests.
// To make every known defect fail the process during integration, run:
// node site-v2/gesture.test.mjs --strict-regressions
const regression=(name,reason,fn)=>test(name,{
  todo:process.argv.includes('--strict-regressions')?false:reason,
},fn);

test('native gesture events cannot double-apply a touch pointer pinch',t=>{
  const f=fixture(t);
  f.emit('pointerdown',{pointerId:1,clientX:100});
  f.emit('pointerdown',{pointerId:2,clientX:200});
  f.emit('gesturestart',{scale:1});
  f.emit('pointermove',{pointerId:2,clientX:250});
  f.emit('gesturechange',{scale:1.5});
  assert.equal(f.camera.length,1);
  assert.equal(f.camera[0][1].scale,1.5);
});

test('a stationary paper tap opens once and releases once',t=>{
  const f=fixture(t),target=paper();
  f.emit('pointerdown',{target});f.emit('pointerup',{target});
  assert.equal(f.taps.length,1);assert.equal(f.taps[0][1].id,'p1');
  assert.equal(f.releases.length,1);idle(f);
});

for(const lifted of [1,2])test(`camera pinch -> one pointer continues without jump (lift ${lifted})`,t=>{
  const f=fixture(t);
  f.emit('pointerdown',{pointerId:1,clientX:100});
  f.emit('pointerdown',{pointerId:2,clientX:200});
  f.emit('pointermove',{pointerId:2,clientX:240});
  const [kind,payload]=f.camera[0];assert.equal(kind,'pinch');
  assert.equal(payload.scale,1.4);assert.equal(payload.dx,20);
  f.emit('pointerup',{pointerId:lifted,clientX:lifted===1?100:240});
  const remaining=lifted===1?2:1, x=remaining===1?100:240;
  f.emit('pointermove',{pointerId:remaining,clientX:x+17,clientY:94});
  assert.deepEqual(f.camera.at(-1),['pan',17,-6]);
  // Compose real engine output with camera geometry at a non-unit zoom.
  const c={x:81,y:-42,zoom:2}, viewport={width:1000,height:800};
  const pinched=updateCamera(c,'pinch',payload,viewport);
  const panned=updateCamera(pinched,'pan',{dx:17,dy:-6},viewport);
  assert.equal(panned.x-pinched.x,17);assert.equal(panned.y-pinched.y,-6);
  f.emit('pointerup',{pointerId:remaining,clientX:x+17,clientY:94});
  assert.equal(f.taps.length,0);idle(f);
});

for(const lifted of [1,2])test(`same-paper pinch -> drag suppresses tap and releases once (lift ${lifted})`,t=>{
  const f=fixture(t),target=paper();
  f.emit('pointerdown',{target});
  f.emit('pointerdown',{target,pointerId:2,clientX:200});
  f.emit('pointermove',{target,pointerId:2,clientX:220});
  const transform=f.object.find(([kind])=>kind==='transform');
  assert.equal(transform[1].id,'p1');assert.equal(transform[2].scale,1.2);
  f.emit('pointerup',{target,pointerId:lifted,clientX:lifted===1?100:220});
  const remaining=lifted===1?2:1, x=remaining===1?100:220;
  f.emit('pointermove',{target,pointerId:remaining,clientX:x+15,clientY:107});
  assert.deepEqual(f.object.at(-1).slice(0,4),['move',f.engine.active,15,7]);
  f.emit('pointerup',{target,pointerId:remaining,clientX:x+15,clientY:107});
  assert.equal(f.camera.length,0);assert.equal(f.taps.length,0);
  assert.equal(f.releases.length,1);idle(f);
});

test('trackpad pan coalesces both axes per frame with screen-pixel signs',t=>{
  const f=fixture(t);
  assert.ok(f.emit('wheel',{deltaX:3,deltaY:8}).defaultPrevented);
  f.emit('wheel',{deltaX:-1,deltaY:4});
  assert.equal(f.camera.length,0);assert.equal(f.frames.size,1);
  f.flush();assert.deepEqual(f.camera,[['pan',-2,-12]]);
});

for(const modifier of ['ctrlKey','metaKey'])test(`${modifier} wheel zoom accumulates at latest cursor anchor`,t=>{
  const f=fixture(t);
  f.emit('wheel',{[modifier]:true,deltaY:10,clientX:300});
  f.emit('wheel',{[modifier]:true,deltaY:15,clientX:330});
  f.flush();assert.deepEqual(f.camera,[['zoom',{delta:18,x:330,y:100}]]);
});

test('wheel line/page units normalize and clamp before coalescing',t=>{
  const f=fixture(t);
  f.emit('wheel',{deltaMode:1,deltaX:2,deltaY:-3});f.flush();
  f.emit('wheel',{deltaMode:2,deltaX:.01,deltaY:1});f.flush();
  assert.deepEqual(f.camera,[['pan',-32,48],['pan',-8,-120]]);
});

regression('drag out and back must not become a paper tap',
  'Track maximum excursion; up currently compares only release to down',t=>{
    const f=fixture(t),target=paper();
    f.emit('pointerdown',{target});f.emit('pointermove',{target,clientX:160});
    f.emit('pointermove',{target,clientX:100});f.emit('pointerup',{target});
    assert.equal(f.releases.length,1);assert.equal(f.taps.length,0);
  });

regression('pointercancel must never open the paper',
  'pointercancel is currently routed through the successful-tap path',t=>{
    const f=fixture(t),target=paper();
    f.emit('pointerdown',{target});f.emit('pointercancel',{target});
    idle(f);assert.equal(f.taps.length,0);
  });

regression('paper drag -> camera pinch must release the original paper lifecycle',
  'Mixed-target pinch overwrites active and drops the paper release (tray stays active)',t=>{
    const f=fixture(t),target=paper();
    f.emit('pointerdown',{target});f.emit('pointermove',{target,clientX:120});
    f.emit('pointerdown',{pointerId:2,clientX:240});
    f.emit('pointermove',{pointerId:2,clientX:250});
    f.emit('pointerup',{pointerId:2,clientX:250});
    f.emit('pointerup',{clientX:120});
    idle(f);assert.equal(f.releases.length,1);assert.equal(f.releases[0][0].id,'p1');
  });

regression('replacing one member of a three-pointer pinch must rebase the pair',
  'Dropping pointer 1 leaves distance/center from pair 1+2 for the new pair 2+3',t=>{
    const f=fixture(t);
    f.emit('pointerdown',{pointerId:1,clientX:100});
    f.emit('pointerdown',{pointerId:2,clientX:200});
    f.emit('pointerdown',{pointerId:3,clientX:500});
    f.emit('pointerup',{pointerId:1,clientX:100});
    f.emit('pointermove',{pointerId:3,clientX:500});
    // A stationary replacement pointer cannot cause any visual transform.
    for(const [kind,p] of f.camera){
      assert.equal(kind,'pinch');assert.equal(p.scale,1);assert.equal(p.dx,0);assert.equal(p.dy,0);
    }
  });

regression('coincident pinch contacts must not emit infinite scale',
  'Guard zero baseline distance and rebase when contacts separate',t=>{
    const f=fixture(t);
    f.emit('pointerdown');f.emit('pointerdown',{pointerId:2});
    f.emit('pointermove',{pointerId:2,clientX:101});
    assert.ok(f.camera.every(([kind,p])=>kind!=='pinch'||Number.isFinite(p.scale)));
  });

regression('pan -> zoom in one frame must preserve the queued pan',
  'wheelQueue stores only the latest kind, losing earlier deltas on mode changes',t=>{
    const f=fixture(t);
    f.emit('wheel',{deltaX:4,deltaY:10});
    f.emit('wheel',{ctrlKey:true,deltaY:25,clientX:300});f.flush();
    assert.deepEqual(f.camera,[['pan',-4,-10],['zoom',{delta:18,x:300,y:100}]]);
  });

regression('zoom -> pan in one frame must preserve the queued zoom',
  'wheelQueue overwrites zoom when the next event is a pan',t=>{
    const f=fixture(t);
    f.emit('wheel',{ctrlKey:true,deltaY:25,clientX:300});
    f.emit('wheel',{deltaX:4,deltaY:10});f.flush();
    assert.deepEqual(f.camera,[['zoom',{delta:18,x:300,y:100}],['pan',-4,-10]]);
  });

// Apple GestureEvent scale is cumulative since gesturestart. This tests the
// missing native-event path only; hardware event delivery needs Safari QA.
// https://developer.apple.com/documentation/webkitjs/gestureevent
regression('Safari native gestures must prevent page zoom and change the camera',
  'bind() has no gesturestart/change/end handlers',t=>{
    const f=fixture(t);
    const start=f.emit('gesturestart',{scale:1,rotation:0,clientX:400,clientY:300});
    const change=f.emit('gesturechange',{scale:1.25,rotation:0,clientX:400,clientY:300});
    f.flush();
    const change2=f.emit('gesturechange',{scale:1.5,rotation:0,clientX:400,clientY:300});
    f.emit('gestureend',{scale:1.5,rotation:0});f.flush();
    assert.ok(start.defaultPrevented&&change.defaultPrevented&&change2.defaultPrevented,'native page gesture must be consumed');
    assert.ok(f.camera.length>0,'native scale must reach the camera');
    let c={x:0,y:0,zoom:1};
    for(const [kind,p,dy] of f.camera)c=updateCamera(c,kind,kind==='pan'?{dx:p,dy}:p,{width:1000,height:800});
    assert.ok(Math.abs(c.zoom-1.5)<1e-8,'cumulative native scale must not compound');
    assert.ok(Math.abs((400-500)*c.zoom+c.x+500-400)<1e-8,'native pinch must keep the cursor anchor');
  });
