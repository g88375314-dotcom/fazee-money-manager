import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readUdhaar } from '../src/lend.ts';

const check = (text: string, type: string, person: string) => {
  const r = readUdhaar(text);
  assert.deepEqual([r?.type, r?.person], [type, person], text);
};
test('udhaar sentences', () => {
  check('I gave 2000 to Ahmed from cash', 'lend', 'Ahmed');
  check('gave Ali Raza 500 from bank account', 'lend', 'Ali Raza');
  check('I have given 700 rs to Sana', 'lend', 'Sana');
  check('Ahmed ko 2000 diye', 'lend', 'Ahmed');
  check('Ahmed returned 500', 'receive', 'Ahmed');
  check('borrowed 5000 from Ali', 'borrow', 'Ali');
  check('returned 500 to Ali', 'repay', 'Ali');
  check('i gave 8000 to simra khan form emergency funds', 'lend', 'Simra Khan');
  check('i gave 8000 to simra khan from bank account', 'lend', 'Simra Khan');
  assert.equal(readUdhaar('petrol ke 500 diye'), null);
});
