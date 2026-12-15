import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {equivalent,chooseRewards,species} from '../public/universe.js';
import {HOSTED_STUFFIES,resolveOfficialStuffyCard} from '../public/stuffies-catalog.js';
const {total,cards}=JSON.parse(readFileSync(new URL('../public/data/cards.json',import.meta.url)));
test('Sinnoh and ten picks join the original collection once',()=>{
  assert.equal(total,267);
  assert.equal(cards.length,total);
  assert.equal(new Set(cards.map(species)).size,total);
  assert.deepEqual(cards.slice(151).map(c=>c.dex),[...Array.from({length:106},(_,i)=>388+i),197,249,250,384,658,722,778,906,909,912]);
  assert.equal(new Set(cards.map(c=>c.src.split('?art=')[1])).size,total);
  for(const c of cards.slice(151)){
    assert.equal(equivalent({physical:true,name:c.species+' ex'},cards),c);
    assert.equal(c.attacks.length,2);
    if(c.evoFrom)assert.ok(cards.some(p=>p.name===c.evoFrom));
    assert.equal(chooseRewards([c],[],new Set(),new Set())[0].id,c.id);
  }
  assert.equal(equivalent({physical:true,name:'Mega Lucario ex'},cards).dex,448);
});
test('Chimchar plush links to the main set',()=>{
  const r=HOSTED_STUFFIES.find(s=>s.key==='chimchar');
  const result=resolveOfficialStuffyCard(r,cards,HOSTED_STUFFIES,(a,b)=>a.id===b.id);
  assert.equal(cards.find(c=>c.id===result.arimonCardId).dex,390);
});
