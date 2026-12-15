import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const base = new URL('../public/',import.meta.url);
const {cards:all}=JSON.parse(readFileSync(new URL('data/cards.json',base)));
const cards=all.slice(0,151);
test('complete gold edition and original card access',()=>{
  assert.equal(cards.length,151);
  assert.equal(cards.filter(c=>c.originalSrc).length,32);
  assert.equal(new Set(cards.map(c=>c.name)).size,151);
  assert.equal(new Set(cards.flatMap(c=>c.attacks.map(a=>a.name))).size,302);
  const images=new Set();
  for (const [i,c] of cards.entries()){
    assert.equal(c.id,String(i+1).padStart(3,'0'));
    assert.equal(c.number,c.id+'/151');
    assert.equal(c.attacks.length,2);
    assert.ok(c.flavor && c.hp && c.type);
    if(c.evoFrom)assert.ok(cards.some(p=>p.name===c.evoFrom));
    for (const src of [c.src,c.originalSrc,c.gold?.src].filter(Boolean)){
      const url=new URL(src,base);
      const hash=createHash('sha256').update(readFileSync(url)).digest('hex').slice(0,16);
      assert.equal(hash,url.searchParams.get('art'));
      if(src===c.src)images.add(hash);
    }
  }
  assert.equal(images.size,151);
});

test('classic cards open first and retain their gold versions',()=>{
  assert.deepEqual(cards.filter(c=>c.gold).map(c=>c.id),['001','004','005','006']);
  for(const c of cards.filter(c=>c.gold)){
    assert.equal(c.src,c.originalSrc);
    assert.ok(c.gold.src.startsWith('assets/gold/'+c.id+'.webp'));
  }
  assert.equal(cards[0].hp,70);
});
