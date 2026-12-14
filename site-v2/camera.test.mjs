import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {updateCamera}=await import('data:text/javascript;base64,'+readFileSync(new URL('./js/camera-geometry.js',import.meta.url)).toString('base64'));
const viewport={width:1000,height:800};
for(const zoom of [.2,.82,2,4]){
  const c={x:81,y:-42,zoom};
  const pan=updateCamera(c,'pan',{dx:70,dy:-33},viewport);
  assert.equal(pan.x-c.x,70);assert.equal(pan.y-c.y,-33);
  for(const delta of [-100,5,120]){
    const p={x:713,y:219,delta};
    const n=updateCamera(c,'zoom',p,viewport);
    const world={x:(p.x-500-c.x)/zoom,y:(p.y-400-c.y)/zoom};
    assert.ok(Math.abs(world.x*n.zoom+n.x+500-p.x)<1e-8);
    assert.ok(Math.abs(world.y*n.zoom+n.y+400-p.y)<1e-8);
  }
  const p={center:{x:650,y:300},dx:24,dy:-18,scale:1.13};
  const n=updateCamera(c,'pinch',p,viewport);
  const wx=(p.center.x-p.dx-500-c.x)/zoom,wy=(p.center.y-p.dy-400-c.y)/zoom;
  assert.ok(Math.abs(wx*n.zoom+n.x+500-p.center.x)<1e-8);
  assert.ok(Math.abs(wy*n.zoom+n.y+400-p.center.y)<1e-8);
}
console.log('PASS: pan screen distance, cursor zoom anchor, moving pinch anchor at four zoom levels');
