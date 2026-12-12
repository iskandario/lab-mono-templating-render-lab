export class SocialArchitecture {
  constructor({toast,telegram=null}) { this.toast=toast; this.telegram=telegram; }
  async share(room='my-paper-room') {
    const url=new URL(location.href); url.searchParams.set('room',room);
    try { if(this.telegram?.share(url.toString(),'бумажная комната')) return; if(navigator.share){await navigator.share({title:'Papergram room',text:'бумажная комната',url:url.toString()});} else {await navigator.clipboard?.writeText(url.toString());this.toast('ссылка скопирована');} } catch {}
  }
}
