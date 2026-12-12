const PAPER='#f4efe6';

function versionAtLeast(tg, version){
  return typeof tg?.isVersionAtLeast==='function' ? tg.isVersionAtLeast(version) : false;
}

function callbackValue(method, key, value){
  return new Promise(resolve=>method(key,value,(error,result)=>resolve({error,result})));
}

function safe(action){try{return action()}catch{return undefined}}

export function createTelegramAdapter({onThemeChange}={}){
  const tg=window.Telegram?.WebApp||null;

  function applyTheme(){
    const theme=tg?.themeParams||{};
    const root=document.documentElement;
    root.style.setProperty('--tg-bg',theme.bg_color||PAPER);
    root.style.setProperty('--tg-text',theme.text_color||'#221c2a');
    root.style.setProperty('--tg-hint',theme.hint_color||'rgba(34,28,42,.58)');
    root.style.setProperty('--tg-button',theme.button_color||'#43117b');
    root.style.setProperty('--tg-button-text',theme.button_text_color||'#fff');
    onThemeChange?.(theme);
  }

  function init(){
    if(!tg) return {embedded:false,version:'web'};
    safe(()=>tg.ready?.());
    safe(()=>tg.expand?.());
    if(versionAtLeast(tg,'6.1')){safe(()=>tg.setHeaderColor?.(PAPER));safe(()=>tg.setBackgroundColor?.(PAPER));}
    if(versionAtLeast(tg,'7.10')) safe(()=>tg.setBottomBarColor?.(PAPER));
    if(versionAtLeast(tg,'7.7')) safe(()=>tg.disableVerticalSwipes?.());
    safe(()=>tg.onEvent?.('themeChanged',applyTheme));
    applyTheme();
    return {embedded:true,version:tg.version||'unknown',platform:tg.platform||'unknown'};
  }

  function haptic(type='selection'){
    const h=tg?.HapticFeedback;
    if(!h||!versionAtLeast(tg,'6.1')) return;
    if(type==='impact') safe(()=>h.impactOccurred?.('light'));
    else if(type==='notification') safe(()=>h.notificationOccurred?.('success'));
    else safe(()=>h.selectionChanged?.());
  }

  async function saveState(key,value){
    localStorage.setItem(key,value);
    const device=tg?.DeviceStorage;
    if(versionAtLeast(tg,'9.0')&&device?.setItem){try{return await callbackValue(device.setItem.bind(device),key,value)}catch{}}
    const cloud=tg?.CloudStorage;
    if(versionAtLeast(tg,'6.9')&&cloud?.setItem && value.length<=4096){try{return await callbackValue(cloud.setItem.bind(cloud),key,value)}catch{}}
    return {error:null,result:false};
  }

  async function loadState(key){
    const device=tg?.DeviceStorage;
    if(versionAtLeast(tg,'9.0')&&device?.getItem){
      try{const {error,result}=await new Promise(resolve=>device.getItem(key,(e,v)=>resolve({error:e,result:v})));if(!error&&result) return result}catch{}
    }
    const cloud=tg?.CloudStorage;
    if(versionAtLeast(tg,'6.9')&&cloud?.getItem){
      try{const {error,result}=await new Promise(resolve=>cloud.getItem(key,(e,v)=>resolve({error:e,result:v})));if(!error&&result) return result}catch{}
    }
    return localStorage.getItem(key);
  }

  function openSettings(){safe(()=>tg?.SettingsButton?.show?.());safe(()=>tg?.SettingsButton?.onClick?.(()=>safe(()=>tg.showPopup?.({title:'Papergram',message:'Настройки будут здесь.',buttons:[{type:'close',text:'понятно'}]}))));}
  function fullscreen(){if(versionAtLeast(tg,'8.0')) safe(()=>tg.requestFullscreen?.()); else safe(()=>tg?.expand?.());haptic('impact');}
  function share(url){
    return shareLink(url,'papergram');
  }

  function shareLink(url,text='papergram'){
    const telegramShare=`https://t.me/share/url?url=${encodeURIComponent(url)}${text?`&text=${encodeURIComponent(text)}`:''}`;
    if(tg?.openTelegramLink) return safe(()=>tg.openTelegramLink(telegramShare));
    if(navigator.share) return navigator.share({title:'papergram',text,url}).catch(()=>false);
    if(navigator.clipboard?.writeText) return navigator.clipboard.writeText(url).then(()=>true).catch(()=>false);
    return false;
  }

  function sharePreparedMessage(messageId){
    if(!tg?.shareMessage||!versionAtLeast(tg,'8.0')||!messageId) return Promise.resolve(false);
    return new Promise(resolve=>{try{tg.shareMessage(messageId,result=>resolve(result===true))}catch{resolve(false)}});
  }

  async function prepareShare(paperId,url){
    const initData=tg?.initData;
    if(!initData||!paperId||!url) return null;
    try{
      const response=await fetch(new URL('api/papergram.php',location.href),{method:'POST',headers:{'Content-Type':'application/json','X-Telegram-Init-Data':initData},body:JSON.stringify({paper_id:paperId,paper_url:url})});
      if(!response.ok) return null;
      const payload=await response.json();
      return payload?.ok&&payload.id?payload:null;
    }catch{return null}
  }

  function shareStory(url){
    if(tg?.shareToStory&&/^https:\/\//.test(url)) return safe(()=>tg.shareToStory(url,{text:'my paper internet'}));
    return false;
  }

  return {tg,init,haptic,saveState,loadState,openSettings,fullscreen,share,shareLink,sharePreparedMessage,prepareShare,shareStory,isTelegram:!!tg};
}
