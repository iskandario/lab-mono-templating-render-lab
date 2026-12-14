export function createTelegramCompat(){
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
