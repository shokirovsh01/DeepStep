import test from 'node:test';
import assert from 'node:assert/strict';
import {append,compare} from '../src/pages/versions.js';

test('history keeps newest entries within count and size limits',()=>{
  const row=code=>({files:[{code}]});
  const old=Array(26).fill(row('old'));
  const newest=row('new');
  const rows=append(old,newest);
  assert.equal(rows.length,25);
  assert.equal(rows[0],newest);
  assert.equal(old.length,26);
  assert.deepEqual(append([row('x'.repeat(2000000))],newest),[newest]);
});
test('line comparison distinguishes replacements and unchanged lines',()=>{
  assert.deepEqual(compare('abc','abc'),[]);
  const parts=compare('abc\nb','abc\nc');
  assert.equal(parts[0].value,'abc\n');
  assert.equal(parts.find(p=>p.removed).value,'b');
  assert.equal(parts.find(p=>p.added).value,'c');
});
