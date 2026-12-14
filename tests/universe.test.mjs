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

import {species,equivalent} from '../public/universe.js';
test('Physical cards map to AriMon by species, including shifted numbering and variants',()=>{
  const roster=Array.from({length:151},(_,i)=>({id:String(i+1).padStart(3,'0')}));
  const mapped=name=>equivalent({name,physical:true},roster)?.id;
  assert.equal(mapped('Pikachu – Nighttime Stroll'),'025');
  assert.equal(mapped('Bulbasaur'),'010');
  assert.equal(mapped('Goldeen'),'118');
  assert.equal(mapped('Mew ex'),'151');
  assert.equal(mapped('Turtwig'),'001');
  assert.equal(mapped('Lucario'),undefined);
  assert.equal(species({physical:true,name:'Mega Lucario ex'}),'lucario');
});
test('Featured species and owned matches have higher odds, other cards remain possible',()=>{
  let seed=37;
  const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const pool=['001','025','151'].map(id=>({id})), counts={'001':0,'025':0,'151':0};
  for(let i=0;i<5000;i++){
    const [card]=chooseRewards(pool,[],new Set(),new Set(),random,[{physical:true,name:'Pikachu'}],1);
    counts[card.id]++;
  }
  assert.ok(counts['001']>counts['025'] && counts['025']>counts['151'] && counts['151']>400);
});
