export function modelKey(card) {
  if(!card||!String(card.id).startsWith('stuffy-'))return null;
  if(['turtwig','pikachu','charmander','chimchar','mewtwo'].includes(card.modelKey))return card.modelKey;
  const name=String(card.name||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  if(/turtwig|turtlewig/.test(name))return 'turtwig';
  if(/pikachu|peekachu|pikachoo/.test(name))return 'pikachu';
  if(/charmander|charmandar/.test(name))return 'charmander';
  if(/chimchar|chimchari|chimari/.test(name))return 'chimchar';
  if(/mewtwo/.test(name))return 'mewtwo';
  return null;
}

/* Procedural plush mesh, based on the photographed Turtwig toy.
   A real 3D object, not photogrammetry or a generated 2D image. */
function turtwig(T) {
  const root=new T.Group();
  const materials=[];
  const material=(color,roughness=.94)=>{
    const m=new T.MeshStandardMaterial({color,roughness,metalness:0});materials.push(m);return m;
  };
  const sage=material(0xbcc7a3), yellow=material(0xe6c54b), tan=material(0xbe9661),
        navy=material(0x202c37), green=material(0x459d78), dark=material(0x202b2d),
        white=material(0xf9f7e9), seam=material(0xb0b694), leafSeam=material(0x337e62);
  // Slightly irregular plush fabric, using a shared procedural bump texture.
  const textureCanvas=document.createElement('canvas');textureCanvas.width=textureCanvas.height=128;
  const ctx=textureCanvas.getContext('2d'), image=ctx.createImageData(128,128);
  let seed=13681;
  for(let i=0;i<image.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const v=100+(seed>>>25);image.data[i]=image.data[i+1]=image.data[i+2]=v;image.data[i+3]=255;}
  ctx.putImageData(image,0,0);
  const tex=new T.CanvasTexture(textureCanvas);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(5,5);
  for(const m of [sage,yellow,tan,navy,green]){m.bumpMap=tex;m.bumpScale=.012;}
  const sphere=new T.SphereGeometry(1,56,40);
  function ellipsoid(m,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0) {
    const o=new T.Mesh(sphere,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(rx,ry,rz);root.add(o);return o;
  }
  function line(points,m,r=.012) {
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    const mesh=new T.Mesh(new T.TubeGeometry(curve,32,r,8,false),m);root.add(mesh);return mesh;
  }
  // Squat quadruped body, oversized head, tan shell with a thick dark fabric rim.
  ellipsoid(sage,0,.52,-.16,.53,.40,.77);
  ellipsoid(navy,0,.83,-.34,.59,.18,.68);
  ellipsoid(tan,0,.94,-.34,.56,.28,.65);
  // Shell stripe follows the rounded dome.
  const stripeGeo=new T.SphereGeometry(1,40,24,0,Math.PI*2,0,Math.PI/2);
  const stripe=new T.Mesh(stripeGeo,navy);stripe.position.set(0,.94,-.34);stripe.scale.set(.565,.286,.092);root.add(stripe);
  // Four plush legs and stitched yellow foot caps.
  for(const x of [-.37,.37])for(const z of [-.65,.28]){
    ellipsoid(sage,x,.32,z,.21,.31,.25,0,0,x*.15);
    ellipsoid(yellow,x,.115,z+.027,.208,.115,.244);
    line([[x-.17,.19,z+.16],[x-.075,.23,z+.25],[x,.19,z+.27],[x+.08,.23,z+.25],[x+.17,.19,z+.16]],yellow,.014);
  }
  ellipsoid(sage,0,.46,-.99,.12,.13,.20,-.4);
  // Huge softly rounded head with a pale yellow lower jaw.
  ellipsoid(yellow,0,.79,.69,.565,.34,.49);
  ellipsoid(sage,0,1.04,.69,.61,.56,.57);
  ellipsoid(tan,0,1.49,.56,.42,.18,.38);
  ellipsoid(tan,0,1.68,.48,.115,.25,.13,-.24);
  // Two leaf-shaped fabric lobes atop the head.
  ellipsoid(green,-.19,1.88,.47,.15,.39,.085,.14,-.22,-.66);
  ellipsoid(green,.20,1.82,.37,.13,.34,.085,-.22,.15,.78);
  line([[-.03,1.69,.54],[-.18,1.89,.56],[-.32,2.10,.53]],leafSeam,.009);
  // Side cheek patches and layered embroidered oval eyes.
  for(const sign of [-1,1]){
    ellipsoid(yellow,sign*.435,.86,.81,.20,.27,.27,0,sign*.38,sign*-.2);
    const yaw=sign*.82;
    ellipsoid(yellow,sign*.405,1.13,1.015,.135,.195,.048,0,yaw);
    ellipsoid(navy,sign*.423,1.13,1.035,.082,.132,.052,0,yaw);
    ellipsoid(white,sign*.424,1.166,1.077,.024,.043,.023,0,yaw);
    ellipsoid(dark,sign*.068,.91,1.208,.014,.027,.008,0,0,sign*-.35);
  }
  line([[0,1.5,.79],[0,1.35,1.10],[0,1.11,1.24],[0,.91,1.22]],seam,.007);
  return {root,dispose(){sphere.dispose();stripeGeo.dispose();root.traverse(o=>{if(o.isMesh&&o.geometry!==sphere&&o.geometry!==stripeGeo)o.geometry.dispose();});for(const m of materials)m.dispose();tex.dispose();}};
}

/* Hand-modeled from the provided front/side/back plush photos. */
function plushKit(T) {
  const root=new T.Group(), materials=[], geometries=new Set();
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),data=ctx.createImageData(128,128);
  let seed=42317;
  for(let i=0;i<data.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const v=110+(seed>>>25);data.data[i]=data.data[i+1]=data.data[i+2]=v;data.data[i+3]=255;}
  ctx.putImageData(data,0,0);
  const tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(5,5);
  const sphere=new T.SphereGeometry(1,56,40);geometries.add(sphere);
  function mat(color,bump=true){const m=new T.MeshStandardMaterial({color,roughness:.96,metalness:0});if(bump){m.bumpMap=tex;m.bumpScale=.011;}materials.push(m);return m;}
  function mesh(g,m,x=0,y=0,z=0){geometries.add(g);const o=new T.Mesh(g,m);o.position.set(x,y,z);root.add(o);return o;}
  function ell(m,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){const o=mesh(sphere,m,x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(rx,ry,rz);return o;}
  function line(points,m,r=.012){return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),32,r,8,false),m);}
  function patch(points,m,z,depth=.065){
    const s=new T.Shape();s.moveTo(...points[0]);for(const p of points.slice(1))s.lineTo(...p);s.closePath();
    return mesh(new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:3,steps:1}),m,0,0,z);
  }
  return {root,mat,ell,line,patch,mesh,dispose(){for(const g of geometries)g.dispose();for(const m of materials)m.dispose();tex.dispose();}};
}
function pikachu(T) {
  const k=plushKit(T),{mat,ell,line,patch}=k;
  const yellow=mat(0xe8ca4b), black=mat(0x24262c), red=mat(0xd92128), brown=mat(0x92552c), white=mat(0xf8f5e9,false), seam=mat(0xcdb347);
  // The toy's seated, elongated body, cheeks and raised paws.
  ell(yellow,0,.70,0,.49,.69,.38);
  ell(yellow,0,1.49,.045,.51,.43,.39);
  for(const s of [-1,1]){
    ell(yellow,s*.43,1.03,.23,.14,.29,.155,0,0,s*.18);
    ell(yellow,s*.37,.18,.20,.23,.18,.28,0,s*.24,s*.18);
    ell(black,s*.184,1.55,.407,.089,.114,.027,0,s*.25,s*-.13);
    ell(white,s*.172,1.59,.433,.032,.042,.012,0,s*.2,s*-.13);
    ell(red,s*.366,1.35,.335,.11,.12,.032,0,s*.54);
  }
  ell(black,0,1.46,.437,.036,.021,.014);
  line([[-.17,1.38,.413],[-.10,1.345,.439],[0,1.37,.449],[.10,1.345,.439],[.17,1.38,.413]],black,.009);
  // Asymmetric ears: the photographed toy has one angled ear.
  for(const [s,angle] of [[-1,.85],[1,-.22]]){
    const baseX=s*.31,baseY=1.78, len=.61;
    const vx=-Math.sin(angle),vy=Math.cos(angle);
    ell(yellow,baseX+vx*.24,baseY+vy*.24,.015,.115,.34,.105,0,0,angle);
    ell(black,baseX+vx*.53,baseY+vy*.53,.015,.105,.17,.091,0,0,angle);
  }
  // Brown back stripes and flat lightning-shaped fabric tail, brown at base.
  ell(brown,0,.91,-.313,.36,.075,.042);
  ell(brown,0,.66,-.332,.38,.075,.042);
  patch([[-.06,.28],[.14,.30],[.26,.61],[.05,.70],[-.01,.48]],brown,-.46);
  patch([[.05,.62],[.27,.67],[.15,1.02],[.42,1.13],[.28,1.30],[-.25,1.56],[-.42,1.29],[-.05,1.11],[-.13,.88]],yellow,-.48,.08);
  line([[0,1.87,.23],[0,1.70,.39],[0,1.57,.42]],seam,.006);
  line([[0,1.03,.34],[0,.74,.345],[0,.39,.30]],seam,.006);
  return k;
}
function charmander(T) {
  const k=plushKit(T),{mat,ell,line,mesh}=k;
  const orange=mat(0xf68a17), cream=mat(0xf1df8c), dark=mat(0x25282c), white=mat(0xf5f4e8), blue=mat(0x16899f), red=mat(0xf34c32), flameYellow=mat(0xf6d43b), seam=mat(0xdc7418);
  ell(orange,0,.76,0,.41,.66,.35);
  ell(cream,0,.73,.305,.30,.49,.10);
  ell(orange,0,1.57,.10,.43,.45,.40);
  ell(orange,0,1.40,.34,.38,.26,.30);
  for(const s of [-1,1]){
    ell(orange,s*.37,1.11,.12,.15,.27,.17,0,0,s*.63);
    ell(orange,s*.29,.46,.02,.23,.32,.23,0,0,s*.16);
    ell(orange,s*.31,.17,.20,.22,.17,.31,0,s*.13);
    for(let j=-1;j<=1;j++)ell(white,s*.31+j*.088,.12,.455,.037,.064,.066,.35,0,j*.10);
    ell(white,s*.27,1.69,.387,.135,.173,.035,0,s*.60,s*-.18);
    ell(blue,s*.278,1.67,.409,.105,.139,.042,0,s*.60,s*-.18);
    ell(dark,s*.278,1.707,.432,.082,.112,.041,0,s*.60,s*-.18);
    ell(white,s*.261,1.745,.463,.038,.049,.018,0,s*.50);
    ell(dark,s*.062,1.45,.631,.012,.025,.012,0,0,s*.30);
  }
  line([[-.30,1.39,.49],[-.19,1.34,.595],[0,1.32,.64],[.19,1.34,.595],[.30,1.39,.49]],dark,.011);
  line([[0,1.98,.19],[0,1.78,.46],[0,1.52,.61]],seam,.006);
  // Curved tapering tail with a pale underside and two-tone fabric flame.
  const centers=[[0,.38,-.22],[0,.27,-.47],[0,.24,-.77],[0,.32,-1.02],[0,.52,-1.18],[0,.72,-1.20]];
  const curve=new T.CatmullRomCurve3(centers.map(p=>new T.Vector3(...p)));
  const geo=new T.TubeGeometry(curve,40,.16,20,false);
  const pos=geo.attributes.position;
  for(let i=0;i<=40;i++){
    const center=curve.getPointAt(i/40),factor=1.24-.75*i/40;
    for(let j=0;j<=20;j++){const idx=i*21+j;const v=new T.Vector3().fromBufferAttribute(pos,idx).sub(center).multiplyScalar(factor).add(center);pos.setXYZ(idx,v.x,v.y,v.z);}
  }
  pos.needsUpdate=true;geo.computeVertexNormals();mesh(geo,orange);
  const underside=new T.CatmullRomCurve3([[0,.20,-.27],[0,.115,-.52],[0,.095,-.76],[0,.21,-1.00],[0,.43,-1.17]].map(p=>new T.Vector3(...p)));
  mesh(new T.TubeGeometry(underside,30,.105,16,false),cream);
  ell(red,0,.86,-1.20,.17,.32,.12,-.18);
  ell(red,-.075,.93,-1.20,.08,.19,.09,-.2,0,.24);
  ell(red,.075,.96,-1.20,.075,.20,.09,-.15,0,-.22);
  ell(red,0,1.06,-1.22,.105,.20,.09,-.30);
  ell(flameYellow,0,.84,-1.10,.13,.23,.07,-.15);
  ell(flameYellow,0,.96,-1.105,.08,.13,.055,-.18);
  return k;
}


function chimchar(T) {
  const k=plushKit(T),{mat,ell,line,mesh}=k;
  const orange=mat(0xe88737), cream=mat(0xf5d8a1), inner=mat(0xe4b17c), dark=mat(0x302324), white=mat(0xfff5e5,false), brown=mat(0x805237), red=mat(0xe94c2b), yellow=mat(0xffd446);
  ell(orange,0,.67,0,.36,.49,.29);
  ell(cream,0,.66,.254,.26,.34,.09);
  ell(orange,0,1.39,.04,.50,.48,.39);
  ell(cream,0,1.35,.344,.412,.32,.105);
  ell(orange,-.09,1.83,.015,.20,.30,.17,0,0,-.40);
  ell(orange,.12,1.78,.025,.15,.22,.15,0,0,.44);
  for(const s of [-1,1]){
    ell(orange,s*.49,1.42,.02,.22,.23,.13,0,s*.12);
    ell(inner,s*.51,1.42,.125,.15,.16,.05);
    ell(white,s*.165,1.46,.424,.105,.14,.027,0,s*.20);
    ell(brown,s*.165,1.45,.452,.07,.105,.024,0,s*.20);
    ell(dark,s*.165,1.47,.472,.049,.077,.018,0,s*.20);
    ell(white,s*.147,1.50,.490,.019,.027,.010);
    ell(orange,s*.38,.74,.055,.13,.33,.13,0,0,s*.45);
    ell(cream,s*.50,.50,.12,.12,.14,.10);
    ell(orange,s*.24,.27,.015,.19,.24,.17);
    ell(cream,s*.24,.115,.18,.19,.12,.24);
    for(let j=-1;j<=1;j++)line([[s*.24+j*.067,.13,.37],[s*.24+j*.067,.10,.40]],brown,.006);
  }
  ell(brown,0,1.32,.453,.032,.023,.010);
  line([[-.16,1.22,.419],[-.085,1.19,.451],[0,1.18,.46],[.085,1.19,.451],[.16,1.22,.419]],dark,.010);
  const tail=new T.CatmullRomCurve3([[0,.42,-.20],[0,.38,-.42],[0,.50,-.61],[0,.70,-.64]].map(p=>new T.Vector3(...p)));
  mesh(new T.TubeGeometry(tail,32,.085,16,false),orange);
  ell(red,0,.83,-.64,.18,.28,.14,-.2);
  ell(red,-.10,.92,-.64,.09,.17,.09,-.2,0,.35);
  ell(red,.07,.99,-.65,.075,.20,.08,-.3,0,-.3);
  ell(yellow,0,.84,-.50,.11,.20,.075,-.15);
  return k;
}


/* Mewtwo: plush proportions from supplied front, side and rear photographs. */
function mewtwo(T) {
  const k=plushKit(T),{mat,ell,line,mesh}=k;
  const pale=mat(0xd4c1d8), purple=mat(0xa080a0), seam=mat(0xb9a6c0),
    white=mat(0xf9f3f6,false), iris=mat(0x936581,false), ink=mat(0x302439,false);
  ell(pale,0,.88,0,.41,.54,.30);
  ell(purple,0,.83,.245,.27,.48,.085);
  ell(pale,0,1.42,-.015,.225,.44,.21);
  ell(pale,0,1.75,.02,.39,.25,.255);
  ell(pale,0,1.78,.185,.335,.20,.115);
  ell(pale,0,2.02,0,.16,.23,.16);
  ell(pale,0,2.28,.05,.34,.35,.29);
  ell(pale,0,2.14,.23,.245,.15,.16);
  for(const s of [-1,1]){
    ell(pale,s*.25,2.55,.005,.10,.18,.095,0,0,-s*.30);
    ell(white,s*.175,2.28,.302,.093,.082,.023,0,s*.34,-s*.20);
    ell(iris,s*.175,2.27,.322,.036,.060,.018,0,s*.34);
    ell(ink,s*.175,2.27,.333,.017,.040,.013,0,s*.34);
    ell(pale,s*.16,2.35,.29,.155,.085,.105,0,s*.15,s*.32);
    ell(ink,s*.052,2.13,.378,.015,.011,.008);
    ell(pale,s*.30,.82,0,.255,.53,.255,0,0,-s*.12);
    ell(pale,s*.29,.28,.025,.095,.27,.12,0,0,s*.16);
    ell(pale,s*.29,.105,.18,.115,.11,.255);
    for(const j of [-1,1])ell(pale,s*.29+j*.065,.095,.365,.077,.085,.16);
    ell(pale,s*.43,1.70,.01,.12,.30,.105,0,0,s*1.02);
    ell(pale,s*.66,1.52,.04,.105,.26,.11,0,0,s*.57);
    ell(pale,s*.78,1.31,.06,.14,.18,.115,0,0,s*.30);
    for(let j=-1;j<=1;j++)ell(pale,s*(.80+j*.09),1.22-j*.055,.105,.075,.08,.082);
    line([[s*.29,1.20,.14],[s*.38,.98,.20],[s*.40,.64,.16],[s*.31,.38,.09]],seam,.007);
  }
  line([[-.075,2.08,.357],[0,2.07,.381],[.075,2.08,.357]],seam,.006);
  line([[0,1.96,.16],[0,1.84,.30],[0,1.67,.27]],seam,.006);
  line([[0,1.24,.23],[0,1.04,.325],[0,.62,.32],[0,.41,.21]],seam,.007);
  const points=[[0,.76,-.23],[-.08,.72,-.47],[-.45,.91,-.65],[-.81,1.11,-.73],[-1.02,.90,-.72],[-1.05,.51,-.62],[-.87,.26,-.45],[-.58,.24,-.31]];
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const g=new T.TubeGeometry(curve,52,.11,20,false),pos=g.attributes.position;
  for(let i=0;i<=52;i++){const c=curve.getPointAt(i/52),t=i/52,f=1.05-.40*Math.sin(Math.PI*t)+.25*t;for(let j=0;j<=20;j++){const ix=i*21+j;const v=new T.Vector3().fromBufferAttribute(pos,ix).sub(c).multiplyScalar(f).add(c);pos.setXYZ(ix,v.x,v.y,v.z);}}
  pos.needsUpdate=true;g.computeVertexNormals();mesh(g,purple);
  ell(purple,-.56,.24,-.31,.18,.13,.14,0,-.4);
  const neck=new T.CatmullRomCurve3([[0,1.71,-.19],[0,1.95,-.33],[0,2.18,-.26]].map(p=>new T.Vector3(...p)));
  mesh(new T.TubeGeometry(neck,20,.055,12,false),pale);
  return k;
}

const models={turtwig,pikachu,charmander,chimchar,mewtwo};
let current=null;
export function closeModelPreview(){
  if(!current)return;
  const c=current;current=null;cancelAnimationFrame(c.frame);c.abort.abort();
  c.asset.dispose();c.floor.geometry.dispose();c.floor.material.dispose();c.renderer.dispose();c.renderer.domElement.remove();
  c.renderer.forceContextLoss?.();
}
export function openModelPreview(key,host){
  closeModelPreview();
  const T=rendererLibrary();
  if(!T||!models[key])throw Error('3D renderer unavailable');
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  let asset;
  try{
    asset=models[key](T);
    const width=Math.max(200,host.clientWidth||300),height=Math.max(200,host.clientHeight||300);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));renderer.setSize(width,height);
    if('outputColorSpace'in renderer&&T.SRGBColorSpace)renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.setClearColor(0x000000,0);
    const {scene,camera,floor}=stage(T,asset,width,height);
    host.replaceChildren(renderer.domElement);
    const abort=new AbortController(),opts={signal:abort.signal};
    const state={renderer,asset,floor,abort,frame:0};current=state;
    let dragging=false,lastX=0,lastY=0,rot=.15,tilt=0,spin=true;
    const canvas=renderer.domElement;canvas.setAttribute('aria-label','Rotatable 3D '+key+' plush');canvas.tabIndex=0;
    canvas.addEventListener('pointerdown',e=>{dragging=true;spin=false;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture?.(e.pointerId);},opts);
    canvas.addEventListener('pointermove',e=>{if(!dragging)return;rot+=(e.clientX-lastX)*.012;tilt=Math.max(-.25,Math.min(.25,tilt+(e.clientY-lastY)*.006));lastX=e.clientX;lastY=e.clientY;},opts);
    const release=()=>{dragging=false;};canvas.addEventListener('pointerup',release,opts);canvas.addEventListener('pointercancel',release,opts);
    canvas.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();spin=false;rot+=e.key==='ArrowLeft'?-.18:.18;}},opts);
    const draw=()=>{if(current!==state)return;if(!document.hidden){if(spin)rot+=.008;asset.root.rotation.y=rot;asset.root.rotation.x=tilt;renderer.render(scene,camera);}state.frame=requestAnimationFrame(draw);};
    draw();
  }catch(e){asset?.dispose();renderer.dispose();renderer.forceContextLoss?.();throw e;}
}
window.addEventListener('pagehide',closeModelPreview);

function stage(T,asset,width,height){
    const scene=new T.Scene(), camera=new T.PerspectiveCamera(33,width/height,.1,30);
    asset.root.updateMatrixWorld(true);
    const bounds=new T.Box3().setFromObject(asset.root),center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
    const radius=Math.max(size.x,size.y,size.z)*.62;
    const distance=radius/Math.sin(Math.min(1,width/height)*33*Math.PI/360);
    const direction=new T.Vector3(.72,.28,1).normalize();
    camera.position.copy(center).addScaledVector(direction,distance);camera.lookAt(center);
    scene.add(new T.HemisphereLight(0xfff6de,0x6e7892,1.55));
    const light=new T.DirectionalLight(0xfff7ea,1.8);light.position.set(3,5,4);scene.add(light);
    const fill=new T.DirectionalLight(0xb3dafa,1.1);fill.position.set(-4,2,-3);scene.add(fill);
    const rim=new T.DirectionalLight(0xffffff,.65);rim.position.set(0,4,-4);scene.add(rim);
    scene.add(asset.root);
    const floor=new T.Mesh(new T.CircleGeometry(1.05,48),new T.MeshBasicMaterial({color:0x9bdfb9,transparent:true,opacity:.16,depthWrite:false}));
    floor.rotation.x=-Math.PI/2;floor.position.y=-.012;scene.add(floor);
    return {scene,camera,floor};
}

let localThree;
export function rendererLibrary(){return window.AFRAME?.THREE||window.THREE||localThree;}
export async function loadLibrary(){
  if(!rendererLibrary())localThree=await import('./vendor/three.module.min.js');
  return rendererLibrary();
}

// A single offscreen WebGL context paints all tiles. Redraw only on interaction.
export async function mountToys(grid,signal){
  const tiles=grid.querySelectorAll('[data-toy]');
  if(!tiles.length)return;
  const T=await loadLibrary();
  if(signal.aborted)return;
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setSize(360,360);
  const assets=new Map();
  signal.addEventListener('abort',()=>{
    for(const {asset,floor} of assets.values()){
      asset.dispose();floor.geometry.dispose();floor.material.dispose();
    }
    renderer.dispose();renderer.forceContextLoss();
  },{once:true});
  for(const tile of tiles){
    await new Promise(requestAnimationFrame);
    if(signal.aborted)return;
    const key=tile.dataset.toy;
    if(!models[key])continue;
    if(!assets.has(key)){
      const asset=models[key](T);
      assets.set(key,{asset,...stage(T,asset,1,1)});
    }
    const {asset,scene,camera}=assets.get(key);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=360;
    canvas.setAttribute('aria-hidden','true');
    const ctx=canvas.getContext('2d');
    let angle=.25,start,dragged=false;
    function draw(){
      asset.root.rotation.y=angle;
      renderer.render(scene,camera);
      ctx.clearRect(0,0,360,360);
      ctx.drawImage(renderer.domElement,0,0);
    }
    draw();
    tile.querySelector('img').replaceWith(canvas);
    const opts={signal};
    canvas.addEventListener('pointerdown',e=>{
      dragged=false;start={x:e.clientX,angle};
      canvas.setPointerCapture(e.pointerId);
    },opts);
    canvas.addEventListener('pointermove',e=>{
      if(!start)return;
      const dx=e.clientX-start.x;
      if(!dragged&&Math.abs(dx)<6)return;
      dragged=true;angle=start.angle+dx*.028;draw();
    },opts);
    canvas.addEventListener('lostpointercapture',()=>{start=null;},opts);
    tile.addEventListener('click',e=>{
      if(dragged&&e.detail){e.stopImmediatePropagation();dragged=false;}
    },{signal,capture:true});
    tile.addEventListener('keydown',e=>{
      if(['ArrowRight','ArrowLeft'].includes(e.key)){
        e.preventDefault();angle+=e.key==='ArrowRight'?.25:-.25;draw();
      }
    },opts);
  }
}
