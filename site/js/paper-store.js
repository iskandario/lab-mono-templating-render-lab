export const STORAGE_KEY='papergram-canvas-v9';

const sources=Array.from({length:18},(_,i)=>`assets/papergram/Скан ${42+i}.jpg`);
const seed={
  camera:{x:0,y:0,zoom:.72},
  objects:sources.map((src,i)=>({
    id:`seed-${i}`,src,
    x:[-400,-240,-80,80,240,400,-390,-230,-70,90,250,390,-400,-240,-80,80,240,400][i],
    y:[-220,-255,-195,-235,-205,-245,-25,-65,-5,-45,-15,-70,175,125,190,145,180,120][i],
    w:[155,175,145,170,150,180,165,155,185,150,175,145,180,155,170,145,180,160][i],
    r:[-3,2,4,-2,3,-1,2,-3,1,-2,3,-1,-2,3,-4,2,-2,3][i]
  }))
};

function parse(value){try{return value?JSON.parse(value):null}catch{return null}}
function normalize(state){if(!state?.objects?.length)return state;state.objects=state.objects.filter(item=>typeof item.src==='string'&&!item.src.startsWith('blob:'));return state}

export function createPaperStore(telegram){
  const saved=parse(localStorage.getItem(STORAGE_KEY));
  const savedState=normalize(saved?.objects?.length? saved : null);
  let state=savedState?.objects?.length? savedState : structuredClone(seed);
  let saveTimer;
  return {
    get(){return state},
    async hydrate(){
      const remote=parse(await telegram.loadState(STORAGE_KEY));
      const normalized=normalize(remote);
      if(normalized?.objects?.length) state=normalized;
      return state;
    },
    scheduleSave(){
      clearTimeout(saveTimer);
      saveTimer=setTimeout(()=>telegram.saveState(STORAGE_KEY,JSON.stringify(state)),120);
    },
    saveNow(){return telegram.saveState(STORAGE_KEY,JSON.stringify(state))},
    reset(){state=structuredClone(seed);this.scheduleSave();return state}
  };
}
