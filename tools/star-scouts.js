// Original Ari space suits. The orbital landscape is seeded by collector ID.
function scout(c){
 const art=document.createElement('canvas');art.width=1416;art.height=1008;
 const g=art.getContext('2d');g.scale(2,2);g.lineJoin='round';g.lineCap='round';
 let seed=+c.id;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const hue=({Fire:12,Grass:145,Water:202,Dark:250,Psychic:293,Electric:43,Ice:180,Fighting:353,Ground:31,Dragon:262,Ghost:273,Normal:25,Bug:77,Steel:214,Rock:18,Poison:312}[c.type]??185)+rand()*34-17;
 const col=(delta,l,s=85)=>'hsl('+(hue+delta)+' '+s+'% '+l+'%)';
 const ink='#1b1639',white='#fff7db',accent=col(120+rand()*120,65),main=col(0,56),shade=col(20,25),shine=col(-10,86);
 function fill(f,w=0,line=ink){g.fillStyle=f;g.fill();if(w){g.lineWidth=w;g.strokeStyle=line;g.stroke()}}
 function oval(x,y,a,b,f,w=0,r=0,line=ink){g.beginPath();g.ellipse(x,y,a,b,r,0,7);fill(f,w,line)}
 function path(d,f,w=0){const p=new Path2D(d);g.fillStyle=f;g.fill(p);if(w){g.strokeStyle=ink;g.lineWidth=w;g.stroke(p)}}
 function grad(y,h,...colors){let b=g.createLinearGradient(0,y,0,y+h);colors.forEach((v,i)=>b.addColorStop(i/(colors.length-1),v));return b}
 function star(x,y,r,f,n=4){g.beginPath();for(let i=0;i<2*n;i++){let a=i*Math.PI/n,b=i%2?r*.32:r;g.lineTo(x+Math.sin(a)*b,y-Math.cos(a)*b)}g.closePath();fill(f)}
 g.fillStyle=grad(0,504,col(60,13),col(24,48),col(-28,75),white);g.fillRect(0,0,708,504);
 for(let i=0;i<190;i++)star(rand()*708,rand()*420,rand()**5*9+1,white);
 const sign=rand()<.5?1:-1;
 g.save();g.translate(354+sign*(176+rand()*90),80+rand()*160);g.rotate(rand()-.5);
 let r=55+rand()*85;
 oval(0,0,r,r,grad(-r,r*2,white,accent,shade));
 oval(0,0,r*1.7,r*.25,'transparent',8,0,'#fff6cba0');
 g.restore();
 for(let i=0;i<3;i++){
  g.beginPath();g.moveTo(0,510);
  for(let x=0;x<780;x+=35)g.lineTo(x,350+i*60-rand()*110);
  g.lineTo(740,520);fill(col(24,42-i*14,55));
 }
 for(let i=0;i<62;i++){
  const x=rand()*708,y=rand()*504;
  oval(x,y,rand()*60,rand()*3,'#ffffd669',0,-.5);
 }
 g.translate(354-sign*44,232);g.rotate(sign*(.06+rand()*.35));g.scale(sign,1);
 const suit=grad(-120,240,shine,main,shade);
 // Jet trails, boots and backpack
 for(let i=0;i<3;i++)oval(-198,208+i*30,183,12,[white,main,accent][i],0,-.46);
 oval(-98,117,57,92,shade,7);
 for(const s of [-1,1]){
  oval(63*s,186,44,66,shade,6,-s*.64);
  oval(92*s,219,49,32,suit,6,-s*.4);
  oval(98*s,227,38,16,ink,0,-s*.4);
  g.save();g.translate(s*70,95);g.rotate(s*(rand()*1.8+.52));
  oval(0,-53,31,72,suit,6);oval(0,-99,38,40,white,6);oval(-25,-88,14,21,white,4);g.restore();
 }
 oval(0,126,88,81,suit,7);oval(0,128,58,55,white,5);
 oval(0,139,33,32,shade,4);star(0,139,28,accent,5);
 // Helmet, crests and ear pieces
 g.rotate(rand()*.32-.16);
 const shape=c.dex%7;
 for(const s of [-1,1]){
  g.save();g.scale(s,1);
  if(shape===0)oval(104,-105,50,68,suit,6,.62);
  if(shape===1)path('M54 -107 Q65 -169 141 -198 L130 -36Z',suit,6);
  if(shape===2)path('M90 -86 Q202 -90 196 -144 Q237 -46 119 -14Z',accent,6);
  if(shape===3){oval(96,-127,7,55,ink,0,.42);oval(119,-174,22,22,accent,5)}
  if(shape===4)for(let j=0;j<3;j++)oval(134,-56+j*24,63-j*10,17,j%2?accent:white,5,-.48);
  if(shape===5)path('M31 -110 Q131 -240 155 -171 Q129 -142 121 -49Z',suit,6);
  if(shape===6)for(let i=0;i<4;i++)oval(110+i*9,-102+i*30,32,32,accent,5);
  g.restore();
 }
 oval(0,-23,152,138,suit,8);oval(0,-12,136,114,ink);
 for(const s of [-1,1]){oval(s*144,-9,26,50,accent,6);oval(s*147,-10,13,28,shade)}
 const skin=grad(-80,170,'#d07847','#ffcf94','#f09b68');
 oval(6,1,119,97,skin,5);
 for(const s of [-1,1]){
  const x=6+s*54;
  oval(x+s*18,40,20,10,'#ef856d');
  if(s===1&&c.dex%5===0)path('M37 13 Q62 -14 86 15 Q61 3 37 22Z',ink);
  else{oval(x,11,23,30,white,3);oval(x+3,12,18,27,'#61331d',3);oval(x+5,10,14,20,ink);oval(x,0,7,8,'white');oval(x+10,20,4,4,white)}
  oval(x,-28,21,5,'#4e271b',0,s*(rand()*.45-.2));
 }
 path('M-22 48 Q6 57 38 43 Q15 104 -22 48Z','#7b283d',4);
 oval(10,65,12,5,'#fe8c88');
 path('M-110 4 Q-139 -116 11 -111 Q123 -108 122 3 L92 -45 Q67 -31 17 -54 Q23 -33 -21 -24 L-16 -48 Q-83 -20 -84 -36Z',grad(-110,95,'#c07934','#6e381c','#33191c'),5);
 for(let i=0;i<4;i++)oval(-73+i*31,-73-i*4,20,7,'#ffca785e',0,-.43);
 oval(0,-139,33,27,accent,5);star(0,-139,21,ink,4+c.dex%4);
 oval(-76,-119,43,7,'#fff9',0,-.46);
 for(let i=0;i<10;i++)star((i%2?1:-1)*(184+rand()*132),rand()*380-160,rand()*16+6,i%3?white:accent);
 return art;
}
