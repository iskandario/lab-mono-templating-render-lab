export function createTelegramCompat(){
  const tg=window.Telegram?.WebApp;
  const root=document.documentElement;
  const applyViewport=()=>{
    const height=tg?.viewportStableHeight||tg?.viewportHeight||window.innerHeight;
    if(height) root.style.setProperty('--tg-viewport-height',`${height}px`);
  };
  const applyTheme=()=>{
    const params=tg?.themeParams||{};
    if(params.bg_color) root.style.setProperty('--paper',params.bg_color);
    if(params.text_color) root.style.setProperty('--charcoal',params.text_color);
  };

  if(tg){
    try{
      tg.ready();
      tg.expand();
      tg.setHeaderColor?.('#eee9dd');
      tg.setBackgroundColor?.('#eee9dd');
      tg.disableVerticalSwipes?.();
      applyTheme();
      applyViewport();
      tg.onEvent?.('themeChanged',applyTheme);
      tg.onEvent?.('viewportChanged',applyViewport);
    }catch{}
  }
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
