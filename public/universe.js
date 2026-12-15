// The game only reads the local collector snapshot. A find is never a transfer.
export function readPhysical() {
  return new Promise((resolve,reject)=>{
    const request = indexedDB.open('arimon-collector-vault',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('snapshots');
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error('Vault busy'));
    request.onsuccess=()=>{
      const db=request.result;
      const q=db.transaction('snapshots').objectStore('snapshots').get('current');
      q.onerror=()=>reject(q.error);
      q.onsuccess=()=>{
        const rows=q.result?.cards || [];
        resolve(rows.filter(c=>c.name && c.status!=='category_only' && !['CODE','BOX-02'].includes(c.space))
          .map(c=>({...c,physical:true,src:c.scan||c.catalogImage||c.originalPhoto||c.imageUrl}))
          .filter(c=>/^(https:\/\/|data:image\/)/i.test(c.src)));
      };
      db.close();
    };
  });
}

const roster = 'turtwig ivysaur venusaur charmander charmeleon charizard squirtle wartortle blastoise bulbasaur caterpie metapod butterfree weedle kakuna beedrill pidgey pidgeotto pidgeot rattata raticate spearow fearow ekans pikachu raichu sandshrew sandslash nidoranf nidorina nidoqueen nidoranm nidorino nidoking clefairy clefable vulpix ninetales jigglypuff wigglytuff zubat golbat oddish gloom vileplume paras parasect venonat venomoth diglett dugtrio meowth persian psyduck golduck mankey primeape growlithe arcanine poliwag poliwhirl poliwrath abra kadabra alakazam machop machoke machamp bellsprout weepinbell victreebel tentacool tentacruel geodude graveler golem ponyta rapidash slowpoke slowbro magnemite magneton farfetchd doduo dodrio seel dewgong grimer muk shellder cloyster gastly haunter gengar onix drowzee hypno krabby kingler voltorb electrode exeggcute exeggutor cubone marowak hitmonlee hitmonchan lickitung koffing weezing rhyhorn rhydon chansey tangela kangaskhan horsea seadra goldeen seaking staryu starmie mrmime scyther jynx electabuzz magmar pinsir tauros magikarp gyarados lapras ditto eevee vaporeon jolteon flareon porygon omanyte omastar kabuto kabutops aerodactyl snorlax articuno zapdos moltres dratini dragonair dragonite mewtwo mew'.split(' ');
const featured = new Set('turtwig greninja lucario umbreon mimikyu fuecoco sprigatito piplup quaxly chimchar lugia hooh rayquaza rowlet'.split(' '));
export function species(card) {
  if (!card.physical) return card.species?.toLowerCase().replace(/[^a-z0-9]/g,'') || roster[Number(card.id)-1] || '';
  return String(card.name||'').toLowerCase().replace(/^.+?['’]s\s+/,'').replace(/['’]/g,'')
    .replace(/\s*(?:\(|–|—).*$/,'').replace(/^(?:(?:mega|alolan|galarian|hisuian|paldean|radiant|dark|shining) )+/,'')
    .replace(/(?: |-)(?:ex|gx|v|vstar|vmax|break|lv\.x)$/,'')
    .replace('♀','f').replace('♂','m').replace(/[^a-z0-9]/g,'');
}
export function equivalent(card,ari){
  const key=species(card);
  return key && ari.find(c=>species(c)===key);
}
function draw(pool,owned,n,random,collection) {
  const left=pool.slice(),out=[];
  while(out.length<n){
    if(!left.length)left.push(...pool);
    const unseen=left.filter(c=>!owned.has(c.id));
    const choices=unseen.length && random()<.82 ? unseen : left;
    const weights=choices.map(c=>{
      const key=species(c);
      if(featured.has(key))return 5;
      return !c.physical && collection.has(key) ? 2 : 1;
    });
    let roll=random()*weights.reduce((a,b)=>a+b,0);
    const card=choices[weights.findIndex(w=>(roll-=w)<0)] || choices.at(-1);
    out.push(card);left.splice(left.indexOf(card),1);
  }
  return out;
}
export function chooseRewards(ari,physical,caught,finds,random=Math.random,collection=physical,count=4) {
  if(!ari.length)throw new Error('No AriMon loaded');
  const keys=new Set(collection.map(species));
  const slots=physical.length ? Math.floor(count/2) : 0;
  const rewards=draw(ari,caught,count-slots,random,keys);
  if(slots)rewards.push(...draw(physical,finds,slots,random,keys));
  for(let i=rewards.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [rewards[i],rewards[j]]=[rewards[j],rewards[i]];
  }
  return rewards;
}
