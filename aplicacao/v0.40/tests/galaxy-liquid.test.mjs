import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {liquidReflection, refractGas} from '../app/galaxy-liquid.ts';

const row = (...pixels) => ({width: pixels.length, height: 1, data: Uint8ClampedArray.from(pixels.flat())});

test('A refração neutra preserva o buffer sem alterar nenhum pixel', () => {
  const gas = row([3,10,80,150], [25,50,110,220], [144,144,144,0]);
  const output = row([0,0,0,0], [0,0,0,0], [0,0,0,0]);
  refractGas(gas, output, row([128,128,0,255]), 3, 1);
  assert.deepEqual(output.data, gas.data);
});

test('A direção do campo desloca a nebulosa e o reflexo aparece mesmo com o céu limpo', () => {
  const gas = row([0,0,0,0], [255,0,0,255], [0,255,0,255]);
  const output = row([0,0,0,0], [0,0,0,0], [0,0,0,0]);
  refractGas(gas, output, row([123,128,0,255]), 3, 1);
  assert.equal(output.data[7] < 10, true);
  assert.equal(output.data[8] > 245, true);
  const reflection = row([0,0,0,0]);
  refractGas(row([0,0,0,0]), reflection, row([128,128,44,255]), 1, 1);
  assert.deepEqual([...reflection.data], [...liquidReflection.map(c => Math.round(c*255)), 44]);
});
