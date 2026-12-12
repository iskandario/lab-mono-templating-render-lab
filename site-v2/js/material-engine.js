export const InteractionState = Object.freeze({REST:'rest', TOUCHED:'touched', LIFTED:'lifted', MOVING:'moving', OPENING:'opening', DISCARDED:'discarded'});

export class Material {
  constructor({name='paper', texture='paper', ink='#32106b', light={x:-.4,y:-.6}}={}) { this.name=name; this.texture=texture; this.ink=ink; this.light=light; }
  apply(node, state=InteractionState.REST) {
    node.dataset.material=this.name;
    node.dataset.interactionState=state;
    node.style.setProperty('--ink',this.ink);
    node.style.setProperty('--light-x',`${this.light.x * 100}%`);
    node.style.setProperty('--light-y',`${this.light.y * 100}%`);
  }
}

export class PaperObject {
  constructor(data) { this.data=data; this.state=InteractionState.REST; this.node=null; }
  mount(node) { this.node=node; this.material=new Material(); this.material.apply(node,this.state); return node; }
  setState(state) { this.state=state; if(this.node) this.material.apply(this.node,state); }
  setTransform({x=this.data.x,y=this.data.y,scale=this.data.scale||1,rotation=this.data.rotation||0}) {
    Object.assign(this.data,{x,y,scale,rotation});
    if(this.node) this.node.style.transform=`translate3d(${x}px,${y}px,0) rotate(${rotation}deg) scale(${scale})`;
  }
}

export class ContactShadow { static mount(node) { const shadow=document.createElement('span'); shadow.className='contact-shadow'; node.append(shadow); return shadow; } }

export const paperMaterial = new Material({name:'papergram-paper'});
