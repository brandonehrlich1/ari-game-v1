import {decodeDescriptor,descriptorFromCanvas} from './card-scanner.js?v=17';
// Normalize each channel once per reference, instead of once per comparison.
function normalize(v){
  if(!v)return null;
  for(let c=0;c<3;c++){
    let sum=0,sq=0;
    for(let i=c;i<v.length;i+=3)sum+=v[i];
    for(let i=c;i<v.length;i+=3){v[i]-=sum/256;sq+=v[i]*v[i];}
    if(sq<256*16)return null;
    const k=1/Math.sqrt(sq*3);
    for(let i=c;i<v.length;i+=3)v[i]*=k;
  }
  return v;
}
let refs=[],last=null,hits=0;
const tile=new OffscreenCanvas(16,16),ctx=tile.getContext('2d',{willReadFrequently:true});
function match(frame){
  const scores=new Float32Array(refs.length);
  const max=Math.min(frame.width,frame.height*5/7);
  for(const frac of [.38,.44,.51,.59,.68,.78,.89,.99]){
    const w=max*frac,h=w*1.4;
    for(const dx of [-.09,0,.09])for(const dy of [-.09,0,.09]){
      const x=(frame.width-w)/2+dx*w,y=(frame.height-h)/2+dy*h;
      if(x<0||y<0)continue;
      ctx.drawImage(frame,x,y,w,h,0,0,16,16);
      const q=normalize(descriptorFromCanvas(tile));
      if(!q)continue;
      for(let i=0;i<refs.length;i++){
        let score=0;const v=refs[i].v;
        for(let j=0;j<768;j++)score+=q[j]*v[j];
        if(score>scores[i])scores[i]=score;
      }
    }
  }
  let top=-1,next=0;
  scores.forEach((s,i)=>{if(top<0||s>scores[top]){next=top<0?0:scores[top];top=i;}else if(s>next)next=s;});
  return top>=0 && scores[top]>=.76 && scores[top]-next>.045 ? refs[top].id : null;
}
self.onmessage=({data})=>{
  if(data.refs){
    refs=data.refs.map(([id,d])=>({id,v:normalize(decodeDescriptor(d))})).filter(r=>r.v);
    return;
  }
  if(data.reset){last=null;hits=0;return;}
  const frame=data.frame;
  try{
    const id=match(frame);
    hits=id && last===id ? hits+1 : 1;last=id;
    self.postMessage({id:hits>=2?id:null,epoch:data.epoch});
  }finally{frame.close();}
};
