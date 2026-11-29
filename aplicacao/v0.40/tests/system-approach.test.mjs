import assert from 'node:assert/strict';
import test from 'node:test';
import { approachFocus, departureOffset, systemApproachAt, systemApproachDuration, systemDestination } from '../lib/system-approach.ts';

test('Cada sistema tem um endereço estável sobre o arco livre do disco', () => {
  const ab10 = systemDestination('ab10');
  assert.deepEqual(ab10,systemDestination('ab10'));
  assert.notDeepEqual(ab10,systemDestination('outro-sistema'));
  const tilt = 37 * Math.PI / 180;
  for (let index=0;index<100;index++) {
    const {x,y} = systemDestination('livro-'+index);
    const horizontal = (x-.5)*Math.cos(tilt)+(y-.5)*Math.sin(tilt);
    const vertical = ((y-.5)*Math.cos(tilt)-(x-.5)*Math.sin(tilt))/.74;
    const radius = Math.hypot(horizontal,vertical)/.481;
    assert(radius>=.61&&radius<=.80);
    assert(y>.65&&y<.86);
  }
});

test('O ponto projetado conduz o zoom, a transferência e a chegada sem mudar de direção', () => {
  const source = {x:108,y:220}, center = {x:218,y:302}, destination = {x:297,y:462};
  let previous = source;
  for (let i=0;i<=100;i++) {
    const frame = systemApproachAt(i/100);
    const focus = approachFocus(source,destination,frame.departureSweep);
    const offset = departureOffset(source,center,focus,frame.departureZoom);
    for (const axis of ['x','y']) {
      assert(Math.abs(center[axis]+(source[axis]-center[axis])*frame.departureZoom+offset[axis]-focus[axis])<1e-9);
      assert(focus[axis]>=previous[axis]);
    }
    if (frame.beacon<.4) assert(frame.arrivalStar>.8);
    previous = focus;
  }
  assert.deepEqual(previous,destination);
});

test('A viagem acelera, cobre distância e desacelera até a projeção de repouso', () => {
  const start = systemApproachAt(0);
  const end = systemApproachAt(1);
  assert.equal(start.departureZoom, 1);
  assert.equal(start.departureSweep, 0);
  assert.equal(start.departureUi, 1);
  assert.equal(start.departureSky, 1);
  assert.equal(start.speed, 0);
  assert.equal(end.speed, 0);
  assert.equal(end.distance, 1);
  assert.equal(end.arrivalZoom, 1);
  assert.equal(end.arrivalBearing, 0);
  assert.equal(end.arrivalUi, 1);
  let previous = start;
  for (let i = 1; i <= 200; i++) {
    const frame = systemApproachAt(i / 200);
    assert(frame.distance > previous.distance);
    assert(frame.arrivalZoom >= previous.arrivalZoom);
    assert(Math.abs(frame.arrivalZoom - previous.arrivalZoom) < .025);
    assert(i <= 100 ? frame.speed > previous.speed : frame.speed < previous.speed);
    previous = frame;
  }
});

test('A estrela de destino aparece antes dos planetas e o campo acompanha a passagem pelo disco', () => {
  const crossing = systemApproachAt(.4);
  assert(crossing.departureZoom > 2);
  assert(crossing.departureDisk > 0);
  assert(crossing.particles > .9);
  assert(crossing.arrivalStar > 0);
  assert.equal(crossing.arrivalPlanets, 0);
  const approach = systemApproachAt(.73);
  assert.equal(approach.departureDisk, 0);
  assert(approach.arrivalPlanets > .8);
  assert(approach.arrivalTracks > 0);
  assert.equal(approach.arrivalUi, 0);
  assert(systemApproachAt(.95).arrivalUi > 0);
  assert.equal(systemApproachAt(1).particles, 0);
});

test('Movimento reduzido conserva a posição e usa só uma passagem curta de opacidade', () => {
  for (const time of [0, .2, .6, 1]) {
    const frame = systemApproachAt(time, true);
    assert.equal(frame.departureZoom, 1);
    assert.equal(frame.departureSweep, 0);
    assert.equal(frame.arrivalZoom, 1);
    assert.equal(frame.arrivalBearing, 0);
    assert.equal(frame.arrivalStar, 1);
    assert.equal(frame.arrivalPlanets, 1);
    assert.equal(frame.particles, 0);
  }
  assert.equal(systemApproachDuration(false, true), 180);
  assert(systemApproachDuration(true, false) >= 3000);
  assert(systemApproachDuration(false, false) <= 5000);
});
