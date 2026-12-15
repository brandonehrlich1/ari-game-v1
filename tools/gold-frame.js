// Draw a single collector card using a supplied art rectangle, with deterministic type and legible moves.
function composeCard(c,src,box){
 const canvas=document.createElement('canvas'),w=800,h=1120;
 canvas.width=w;canvas.height=h;
 const g=canvas.getContext('2d');g.imageSmoothingQuality='high';
 const ink='#201b18',gold=['#a05a14','#ffe061','#fffbd8','#e69715','#ffe864','#fff8b9','#cd740b','#ffda52','#fff6b1','#b26612'];
 function grad(x,y,u,v,colors){const p=g.createLinearGradient(x,y,u,v);colors.forEach((a,i)=>p.addColorStop(i/(colors.length-1),a));return p}
 function panel(x,y,a,b,r,fill,line,size=1){
  g.beginPath();g.roundRect(x,y,a,b,r);
  if(fill){g.fillStyle=fill;g.fill()}if(line){g.strokeStyle=line;g.lineWidth=size;g.stroke()}
 }
 function txt(t,x,y,size,align='left',color=ink,max=750,font='900',family='Arial'){
  g.font=font+' '+size+'px "'+family+'",sans-serif';g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(t,x,y,max)
 }
 function circle(x,y,r,fill){g.fillStyle=fill;g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill()}
 const colors={Dark:['#8098b2','#e1edf9','#354256','☾'],Dragon:['#aa96ff','#f6ecff','#634aab','✦'],Steel:['#bbc9d9','#fff','#576575','✧'],Ice:['#80e8f3','#ddfcff','#339fbb','❄'],Ghost:['#be9feb','#efe6ff','#603598','☾'],Ground:['#ebb379','#fff2da','#a15835','◆'],Rock:['#d8b490','#fff4ce','#9c6847','◆'],Bug:['#bfdb65','#f0ffce','#64952d','✽'],Poison:['#db91db','#ffe6ff','#883a99','✹'],Normal:['#dfcea9','#fff4cf','#b18e63','★'],Grass:['#93d777','#ecffbd','#279549','❧'],Water:['#8bcfff','#e3f6ff','#1f82cd','💧'],Fire:['#ff9365','#ffe5cc','#e53821','🔥'],Fighting:['#eaa079','#ffdfb3','#bd5531','✦'],Psychic:['#cc94fa','#ffe1ff','#9b4bd5','◉'],Electric:['#ffcf36','#fff6b8','#e4940e','ϟ'],Colorless:['#cfced5','#fff9e5','#807e8b','★']};
 function pip(x,y,r,type){
  const [a,b,d,s]=colors[type]||colors.Colorless;
  circle(x,y+2,r+1,'#714715');const p=g.createRadialGradient(x-r*.3,y-r*.45,r*.08,x,y,r);
  ['#fff',b,a,d].forEach((v,i)=>p.addColorStop([0,.28,.65,1][i],v));circle(x,y,r,p);
  g.save();g.translate(x,y);g.scale(r/30,r/30);g.fillStyle=ink;
  const paths={Water:'M0 -21 Q18 1 15 9 A16 15 0 1 1 -15 2Z',Electric:'M4 -22 L-16 4 L-2 4 L-8 22 L17 -6 L3 -6 L12 -22Z',Grass:'M-13 15 Q-26 -13 16 -19 Q23 14 -8 15 L9 -10Z',Fire:'M-4 -22 Q13 -13 10 0 L15 -5 Q26 14 3 19 Q8 10 0 3 Q-8 11 -4 19 Q-26 11 -12 -10 L-10 0 Q-2 -9 -4 -22Z'};
  if(paths[type])g.fill(new Path2D(paths[type]));else txt(s,0,2,38,'center');g.restore()
 }
 const [a,b,d]=colors[c.type]||colors.Colorless;
 const foil=grad(0,0,800,390,gold);
 panel(0,0,w,h,43,foil);panel(5,5,790,1110,40,null,'#ffffcf',3);
 panel(18,18,764,1084,30,grad(0,0,800,1000,[a,b,a,b,a]),'#99520b',3);
 g.save();g.beginPath();g.roundRect(19,19,762,1082,29);g.clip();
 let seed=+c.id;function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
 for(let i=0;i<42000;i++){g.fillStyle=i%2?'#ffffff26':'#6838000c';g.fillRect(rand()*800,rand()*1120,1.55,1.55)}
 g.restore();
 g.save();g.translate(40,73);g.rotate(-.06);g.font='1000 49px "Arial Rounded MT Bold",Arial';g.lineJoin='round';g.textBaseline='middle';
 g.lineWidth=13;g.strokeStyle='#102a65';g.strokeText('AriMon',0,3,164);g.lineWidth=8;g.strokeStyle='#1957a7';g.strokeText('AriMon',0,0,164);g.fillStyle='#ffda25';g.fillText('AriMon',0,0,164);g.restore();
 txt(c.name,228,77,50,'left',ink,343);txt(c.hp+' HP',680,78,39,'right','#ac2914',97);pip(727,75,33,c.type);
 panel(34,128,732,526,18,'#864810');panel(36,126,728,524,18,grad(45,126,656,645,gold),'#fff5b8',2);
 g.save();g.beginPath();g.roundRect(46,136,708,504,12);g.clip();
 const [x,y,sw,sh]=box;
 g.drawImage(src,x,y,sw,sh,46,136,708,504);
 const wash=grad(0,0,0,642,['#0000','#0000','#0000','#0000','#0000','#11051664']);
 g.fillStyle=wash;g.fillRect(46,136,708,504);
 for(let i=0;i<16;i++){const x=56+rand()*690,y=142+rand()*478;if(x>180&&x<620)continue;
  const r=rand()*10+2;g.fillStyle='#fffbd9df';g.beginPath();g.moveTo(x-r,y);g.lineTo(x-1,y-1);g.lineTo(x,y-r*1.5);g.lineTo(x+1,y-1);g.lineTo(x+r,y);g.lineTo(x+1,y+1);g.lineTo(x,y+r*1.5);g.lineTo(x-1,y+1);g.fill()}
 g.restore();
 panel(44,111,145,37,17,grad(44,111,44,149,['#ffed8c','#ffffc7','#e5a022']),'#91510d',2);
 txt(c.stage.toUpperCase(),116,131,21,'center',ink,120);
 g.shadowColor='#151020';g.shadowBlur=7;g.shadowOffsetY=2;
 txt((c.evoFrom?'Evolves from '+c.evoFrom:(c.region ? c.region+' • Star Scouts' : 'AriMon Base Set')).toUpperCase(),63,614,19,'left','#fff',460);
 txt(c.type.toUpperCase(),734,614,19,'right','#fff',146);
 g.shadowBlur=0;g.shadowOffsetY=0;
 c.attacks.forEach((move,i)=>{
  const y=718+i*116;
  const cost=move.cost.slice(0,3);cost.forEach((t,j)=>pip(77+j*53,y,24,t));
  txt(move.name,224,y+2,43,'left',ink,417);txt(move.dmg,743,y+2,50,'right',ink,92)
 });
 g.fillStyle='#64320585';g.fillRect(50,776,700,2);
 panel(50,909,700,86,9,'#fffff050','#8e5b2477',2);
 txt('“'+c.flavor+'”',400,952,29,'center',ink,663,'italic bold','Trebuchet MS');
 txt('Ari Studios',53,1049,27);txt(c.rarity.toUpperCase(),401,1049,19,'center',ink,210);txt(c.number,698,1049,28,'right');
 txt(/rare/i.test(c.rarity)&&!/uncommon/i.test(c.rarity)?'★':/uncommon/i.test(c.rarity)?'◆':'●',730,1049,28,'center');
 return canvas
}
