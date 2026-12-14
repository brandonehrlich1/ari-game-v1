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
function draw(pool, owned, n, random) {
  const left=pool.slice(), out=[];
  while(out.length<n) {
    if(!left.length)left.push(...pool);
    const unseen=left.filter(c=>!owned.has(c.id));
    const choices=unseen.length && random()<.82 ? unseen : left;
    const card=choices[Math.floor(random()*choices.length)];
    out.push(card); left.splice(left.indexOf(card),1);
  }
  return out;
}
export function chooseRewards(ari, physical, caught, finds, random=Math.random) {
  if (!ari.length) throw new Error('No AriMon loaded');
  const rewards=draw(ari,caught,physical.length ? 2 : 4,random);
  if (physical.length) rewards.push(...draw(physical,finds,2,random));
  for(let i=rewards.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [rewards[i],rewards[j]]=[rewards[j],rewards[i]];
  }
  return rewards;
}
