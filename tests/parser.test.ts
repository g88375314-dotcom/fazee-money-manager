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
test('run-on multi-entry paragraph with sums, overrides, typos, and family/gift expenses', () => {
  const sample = 'Bought 5000 unstitched clothes for myself 5000 perfume of myself Gave 9000 to a friend for his marriage 800+300+1560+ 300 +200 +1400 +450 +350+  spent in home expenses Bought locks and switch  boardfor home at 1800 +1820 ,count it as home expenses  and als1000 in daily expenses , spent on personal snacks 220 fuel in bike Paid 13850 on my mobile installment Gave 10,000 to dad Gave 5000 to sister1400 for mobile package Gave 500 to another sister';
  const items = read(sample);
  assert.equal(items.length, 12);
  assert.deepEqual(
    items.map((i) => [i.type, i.amount, i.category]),
    [
      ['expense', 500000, 'Shopping'],
      ['expense', 500000, 'Personal'],
      ['expense', 900000, 'Gifts & Events'],
      ['expense', 536000, 'Home Expenses'],
      ['expense', 362000, 'Home Expenses'],
      ['expense', 100000, 'Daily Expenses'],
      ['expense', 22000, 'Transport'],
      ['expense', 1385000, 'Installments'],
      ['expense', 1000000, 'Family'],
      ['expense', 500000, 'Family'],
      ['expense', 140000, 'Bills'],
      ['expense', 50000, 'Family'],
    ],
  );
  assert.match(items[3].comment, /800\+300\+1560\+300\+200\+1400\+450\+350/);
  assert.match(items[4].comment, /1800\+1820/);
});

