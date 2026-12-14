import test from 'node:test';
import assert from 'node:assert/strict';
import {surface} from '../public/finish.js';
test('catalog options never confirm a physical finish',()=>{
  assert.equal(surface({variants:{holo:true}}).kind,'');
  assert.equal(surface({variant:'Possible reverse holo'}).label,'Reverse holo · likely');
  assert.equal(surface({variant:'non-holo owner confirmed'}).label,'Non-holo');
  assert.equal(surface({variant:'confetti holo',finish:'Reverse holo'}).label,'Reverse holo');
});
