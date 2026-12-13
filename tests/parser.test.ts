import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/parser.ts';

const read = (text: string) => parse(text, '2026-12-13T10:00', {}, []).items;

test('cash expense with comment', () => {
  const [i] = read('Paid 1,200 cash for bike repair, changed brake pads');
  assert.deepEqual([i.type, i.amount, i.acc, i.category], ['expense', 120000, 2, 'Repairs']);
  assert.match(i.comment, /brake pads/);
});
test('two entries from the main account', () => {
  assert.deepEqual(read('petrol 500 and lunch 300').map((i) => [i.amount, i.acc]), [[50000, 1], [30000, 1]]);
});
test('ATM withdrawal is a transfer to cash', () => {
  const [i] = read('10000 ATM se nikale');
  assert.deepEqual([i.type, i.acc, i.to], ['transfer', 1, 2]);
});
test('emergency fund transfer', () => {
  const [i] = read('transferred 5000 to emergency fund');
  assert.deepEqual([i.type, i.acc, i.to], ['transfer', 1, 3]);
});
test('yesterday changes the date', () => {
  assert.equal(read('chai 100 yesterday')[0].date, '2026-12-12T10:00');
});
test('unclear text is not guessed', () => {
  assert.equal(read('hello there').length, 0);
});
