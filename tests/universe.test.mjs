import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseRewards } from '../public/universe.js';
import { scannerSimilarity,scannerDescriptor } from '../public/card-scanner.js';
const ari = Array.from({length:8},(_,i)=>({id:String(i)}));
const physical = Array.from({length:4},(_,i)=>({physical:true,id:'sample-'+i}));
test('Mixed hunts retain original cards and physical copies without mutating either inventory',()=>{
  const saved = JSON.stringify([ari,physical]);
  const result=chooseRewards(ari,physical,new Set(),new Set(),()=>.2);
  assert.equal(result.length,4);
  assert.equal(result.filter(c=>c.physical).length,2);
  assert.equal(new Set(result).size,4);
  assert.equal(JSON.stringify([ari,physical]),saved);
});
test('No vault, all caught and single-card pools still yield four rewards',()=>{
  const caught=new Set(ari.map(c=>c.id));
  assert.ok(chooseRewards(ari,[],caught,new Set()).every(c=>!c.physical));
  assert.equal(chooseRewards(ari.slice(0,1),[],caught,new Set()).length,4);
});
test('Scan comparison ignores uniform light changes and rejects blank images',()=>{
  const data=Array.from({length:768},(_,i)=>i%130);
  const ref=scannerDescriptor(data);
  assert.ok(scannerSimilarity(ref,scannerDescriptor(data.map(n=>n+45)))>.99);
  assert.equal(scannerSimilarity(ref,new Float32Array(768)),0);
  assert.equal(scannerDescriptor([1,2]),null);
});
