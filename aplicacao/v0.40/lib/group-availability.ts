import {addDays, occursOn, type SessionInput} from './schedule.ts';

export const SLOTS_PER_DAY=48;
export const AVAILABILITY_LABELS={unknown:'Desconhecida',free:'Livre',busy:'Ocupado',preferred:'Preferencial'} as const;
export type Availability=keyof typeof AVAILABILITY_LABELS;
export type CalendarTiming=Pick<SessionInput,'kind'|'date'|'startTime'|'duration'|'frequency'|'until'>;
export type AvailabilityEntry={date:string;slot:number;state:Exclude<Availability,'unknown'>};
export type GroupInfo={id:string;name:string;owner:boolean;memberCount:number};
export type GroupMember={handle:string;owner:boolean;self:boolean;slots:Availability[]};
export type GroupPeriod={date:string;start:number;end:number;preferred:number};
export type GroupCalendar={start:string;members:GroupMember[];suggestions:GroupPeriod[]};

export function availabilityForWeek(start:string, entries:AvailabilityEntry[], events:CalendarTiming[]){
 const days=Array.from({length:7},(_,i)=>addDays(start,i));
 const slots=Array.from<unknown,Availability>({length:7*SLOTS_PER_DAY},()=> 'unknown');
 const indexByDate=new Map(days.map((date,i)=>[date,i]));
 for(const entry of entries){
  const day=indexByDate.get(entry.date);
  if(day!==undefined && entry.slot>=0 && entry.slot<SLOTS_PER_DAY)slots[day*SLOTS_PER_DAY+entry.slot]=entry.state;
 }
 const occurrenceDays=[addDays(start,-1),...days];
 for(const event of events){
  for(let day=0;day<occurrenceDays.length;day++){
   if(!occursOn(event,occurrenceDays[day]))continue;
   const [hours,minutes]=event.startTime.split(':').map(Number);
   const begin=(day-1)*1440+hours*60+minutes;
   const end=Math.min(slots.length,Math.ceil((begin+event.duration)/30));
   for(let i=Math.max(0,Math.floor(begin/30));i<end;i++)slots[i]='busy';
  }
 }
 return slots;
}

export function availableCount(members:GroupMember[], slot:number){
 return members.filter(member=>member.slots[slot]==='free'||member.slots[slot]==='preferred').length;
}

export function compatiblePeriods(start:string, members:GroupMember[],minimumSlots=4){
 if(!members.length)return [];
 const result:GroupPeriod[]=[];
 let first=-1, preferred=0;
 for(let slot=0;slot<=7*SLOTS_PER_DAY;slot++){
  const available=slot<7*SLOTS_PER_DAY&&availableCount(members,slot)===members.length;
  if(!available){
   if(first>=0&&slot-first>=minimumSlots)result.push({date:addDays(start,Math.floor(first/SLOTS_PER_DAY)),start:first%SLOTS_PER_DAY,end:first%SLOTS_PER_DAY+slot-first,preferred});
   first=-1;
   preferred=0;
   continue;
  }
  if(first===-1)first=slot;
  preferred+=members.filter(member=>member.slots[slot]==='preferred').length;
 }
 return result.sort((a,b)=>b.preferred-a.preferred||a.date.localeCompare(b.date)||a.start-b.start).slice(0,8);
}

export function slotTime(slot:number){
 return String(Math.floor(slot/2)%24).padStart(2,'0')+':'+(slot%2?'30':'00');
}
