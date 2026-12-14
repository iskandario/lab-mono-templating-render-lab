export function updateCamera(camera,kind,payload,viewport){
  if(kind==='pan')return {...camera,x:camera.x+payload.dx,y:camera.y+payload.dy};
  const scale=kind==='zoom'?Math.exp(-payload.delta*.008):payload.scale;
  const zoom=Math.max(.15,Math.min(5,camera.zoom*scale));
  const ratio=zoom/camera.zoom;
  const point=kind==='zoom'?payload:payload.center;
  const dx=kind==='pinch'?payload.dx:0,dy=kind==='pinch'?payload.dy:0;
  const ax=point.x-viewport.width/2,ay=point.y-viewport.height/2;
  return {zoom,x:ax-(ax-dx-camera.x)*ratio,y:ay-(ay-dy-camera.y)*ratio};
}
