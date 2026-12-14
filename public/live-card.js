import {equivalent} from './universe.js?v=15';

// Use the visible camera crop. A single low-resolution frame may be in flight.
export function watchCards(video,cards,ari,active,claim){
  const groups=new Map();
  for(const c of cards)if(c.scanDescriptor && !groups.has(c.scanDescriptor))groups.set(c.scanDescriptor,c);
  if(!groups.size || !window.Worker || !window.createImageBitmap || !window.OffscreenCanvas)return ()=>{};
  let worker;
  try{worker=new Worker(new URL('./card-live-worker.js',import.meta.url),{type:'module'});}
  catch{return ()=>{};}
  const lookup=new Map([...groups.values()].map(c=>[c.id,c]));
  const button=document.createElement('button');
  button.id='live-card';button.hidden=true;document.body.append(button);
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  let busy=false,closed=false,epoch=0,match=null,misses=0,claimed=null,paused=false;
  function hide(){button.hidden=true;match=null;}
  function pause(){
    hide();
    if(!paused){paused=true;epoch++;worker.postMessage({reset:true});}
  }
  function stop(){
    if(closed)return;
    closed=true;clearInterval(timer);worker.terminate();button.remove();
    document.removeEventListener('visibilitychange',pause);
  }
  button.onclick=()=>{
    if(!match || !active())return;
    const card=match;
    claimed=card.id;misses=0;pause();
    claim(card,equivalent(card,ari));
  };
  worker.onmessage=({data})=>{
    busy=false;
    if(closed || data.epoch!==epoch || !active())return;
    const card=lookup.get(data.id);
    if(!card){
      if(++misses>=3){hide();claimed=null;}
      return;
    }
    misses=0;
    if(card.id===claimed || card===match)return;
    match=card;
    const digital=equivalent(card,ari);
    const img=new Image();img.alt='';img.referrerPolicy='no-referrer';img.src=digital?.src||card.src;
    const label=document.createElement('span');label.textContent=card.name;
    const action=document.createElement('strong');action.textContent=digital?'Catch '+digital.name:'Catch this card';
    label.append(action);button.replaceChildren(img,label);button.hidden=false;
  };
  worker.onerror=e=>{console.warn("Live cards unavailable",e.message);stop();};
  async function tick(){
    if(closed)return;
    if(document.hidden || !active() || video.readyState<2 || !video.videoWidth){pause();return;}
    if(busy)return;
    paused=false;busy=true;
    const sent=epoch;
    try{
      const w=video.videoWidth,h=video.videoHeight;
      const aspect=video.clientWidth/(video.clientHeight||1);
      if(!aspect){busy=false;return;}
      const sw=Math.min(w,h*aspect),sh=sw/aspect;
      canvas.width=Math.round(320*sw/Math.max(sw,sh));canvas.height=Math.round(320*sh/Math.max(sw,sh));
      ctx.drawImage(video,(w-sw)/2,(h-sh)/2,sw,sh,0,0,canvas.width,canvas.height);
      const frame=await createImageBitmap(canvas);
      if(closed||sent!==epoch){frame.close();busy=false;return;}
      worker.postMessage({frame,epoch:sent},[frame]);
    }catch{stop();}
  }
  const timer=setInterval(tick,390);
  document.addEventListener('visibilitychange',pause);
  worker.postMessage({refs:[...groups].map(([d,c])=>[c.id,d])});
  return stop;
}
