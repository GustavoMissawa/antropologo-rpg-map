import test from 'node:test';
import assert from 'node:assert/strict';
import {availabilityForWeek,compatiblePeriods} from '../lib/group-availability.ts';
import {nextDemoReset} from '../lib/demo-expiry.ts';

test('Meia-noite em São Paulo expira contas em uma única fronteira de servidor',()=>{
 const midnight=Date.parse('2026-12-20T03:00:00Z');
 assert.equal(nextDemoReset(midnight-24*3600_000),midnight);
 assert.equal(nextDemoReset(midnight-1),midnight);
 assert.equal(nextDemoReset(midnight),midnight+24*3600_000);
});

test('A disponibilidade respeita sessões sobrepostas, recorrências e a virada de dia',()=>{
 const start='2026-12-21';
 const events=[
  {date:'2026-12-13',kind:'recurring',frequency:'weekly',until:null,startTime:'23:45',duration:45},
  {date:start,kind:'one-shot',frequency:null,until:null,startTime:'00:15',duration:60},
 ];
 const slots=availabilityForWeek(start,[{date:start,slot:0,state:'preferred'},{date:start,slot:3,state:'free'}],events);
 assert.deepEqual(slots.slice(0,5),['busy','busy','busy','free','unknown']);
 const lunar=availabilityForWeek('2027-02-28',[],[{date:'2027-01-31',kind:'recurring',frequency:'monthly',until:'2027-02-28',startTime:'22:00',duration:60}]);
 assert.deepEqual(lunar.slice(44,47),['busy','busy','unknown']);
});

test('Sugestões contínuas excluem estados desconhecidos e podem cruzar a meia-noite',()=>{
 const start='2026-12-21';
 const members=['a','b'].map(handle=>({handle,owner:false,self:false,slots:Array(336).fill('unknown')}));
 members[0].slots.fill('preferred',46,54);
 members[1].slots.fill('free',47,53);
 assert.deepEqual(compatiblePeriods(start,members),[{date:start,start:47,end:53,preferred:6}]);
 members[1].slots[50]='unknown';
 assert.deepEqual(compatiblePeriods(start,members),[]);
});
