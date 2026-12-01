import assert from 'node:assert/strict';
import test from 'node:test';
import {galaxyColors} from '../lib/galactic-space.ts';
import {stellarBrightness, stellarChannels, stellarFalloff, stellarSprites, stellarTone, stellarTwinkle} from '../lib/stellar-light.ts';

test('A distribuição estelar favorece brilhos discretos, com seis tons e halo suave', () => {
  const samples = Array.from({length: 100}, (_, i) => i/100);
  assert.equal(samples.filter(sample => stellarBrightness(sample) < .1).length, 57);
  assert.equal(new Set(samples.map(stellarTone)).size, 6);
  assert.equal(stellarTone(.94), 5);
  assert.deepEqual(stellarChannels(0, false), galaxyColors[0].map(channel => channel * 255));
  assert.ok(stellarChannels(5, true).every((channel, i) => channel < stellarChannels(5, false)[i]));
  const levels = [0, .18, .57, .76, 1].map(stellarFalloff);
  assert.ok(levels.every((level, i) => i === 0 || level < levels[i - 1]));
  assert.equal(levels.at(-1), 0);
});

test('A cintilação estelar tem fase determinística e amplitude discreta', () => {
  const samples = Array.from({length: 120}, (_, i) => stellarTwinkle(i / 10, .81));
  assert.ok(samples.every(value => value >= .82 - Number.EPSILON && value <= 1));
  assert.equal(samples[40], stellarTwinkle(4, .81));
  assert.notEqual(samples[40], stellarTwinkle(4, .27));
  assert.notEqual(samples[40], samples[41]);
});

test('Home e cometa compartilham pequenos carimbos por documento, tom e tema', () => {
  function createDocument() {
    const canvases = [];
    const document = {createElement() {
      const canvas = {getContext() {
        return {
          createImageData(width, height) { return {data: new Uint8ClampedArray(width * height * 4)}; },
          putImageData(image) { canvas.pixels = image.data; },
        };
      }};
      canvases.push(canvas);
      return canvas;
    }};
    return {document, canvases};
  }
  const {document, canvases} = createDocument();
  const homeSprite = stellarSprites(document);
  const cometSprite = stellarSprites(document);
  const dark = homeSprite(5, false);
  assert.equal(cometSprite(5, false), dark);
  const light = cometSprite(5, true);
  assert.notEqual(light, dark);
  assert.deepEqual([dark.width, dark.height], [16, 16]);
  assert.equal(dark.pixels[3], 0);
  assert.equal(dark.pixels[(8 * 16 + 8) * 4 + 3], 255);
  assert.notDeepEqual(dark.pixels, light.pixels);
  assert.equal(canvases.length, 2);
  assert.notEqual(stellarSprites(createDocument().document)(5, false), dark);
});
