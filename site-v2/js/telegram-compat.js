export function createTelegramCompat(){
  const tg=window.Telegram?.WebApp;
  tg?.ready(); tg?.expand();
  if(tg?.themeParams?.bg_color) document.documentElement.style.setProperty('--paper',tg.themeParams.bg_color);
  return {
    haptic(type='selection'){try{tg?.HapticFeedback?.impactOccurred(type==='notification'?'medium':'light')}catch{}},
    share(url,text){try{tg?.openTelegramLink?.(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`);return true}catch{return false}}
  };
}
