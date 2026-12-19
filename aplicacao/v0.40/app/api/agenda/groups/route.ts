import {sql} from 'drizzle-orm';
import {getDb} from '../../../../db';
import {digest,randomHex} from '../../../../lib/demo-auth';
import {limitAuth,mutationBody,requirePlayer,RouteError,routeFailure} from '../../../../lib/player-server';
import {addDays,validDate} from '../../../../lib/schedule';
import {availabilityForWeek,compatiblePeriods,type AvailabilityEntry,type CalendarTiming,type GroupMember} from '../../../../lib/group-availability';
import {json} from '../../../../lib/storage';

const memberLimit=16, groupLimit=20;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function groupName(value:unknown){
 const name=typeof value==='string'?value.trim():'';
 if(!name||name.length>80)throw new RouteError('Informe um nome de até 80 caracteres.',400);
 return name;
}

function joinCode(value:unknown){
 const code=typeof value==='string'?value.trim().replaceAll('-','').toLowerCase():'';
 if(!/^[0-9a-f]{16}$/.test(code))throw new RouteError('Informe um código de convite válido.',400);
 return code;
}

export async function GET(request:Request){
 try{
  const player=await requirePlayer(request);
  const db=getDb();
  const {searchParams}=new URL(request.url);
  const group=searchParams.get('group');
  const me=player.userId;
  const now=Date.now();
  if(!group){
   const groups=await db.all<{id:string;name:string;owner:0|1;memberCount:number}>(sql`
    select g.id,g.name,(g.owner_id=${me}) as owner,
      (select count(*) from demo_group_members m join demo_accounts a on a.calendar_key=m.user_id
       where m.group_id=g.id and a.expires_at>${now}) as memberCount
    from demo_group_members self join demo_groups g on g.id=self.group_id
    join demo_accounts viewer on viewer.calendar_key=self.user_id
    where self.user_id=${me} and viewer.expires_at>${now}
    order by g.name,g.id`);
   return json(groups.map(g=>({...g,owner:!!g.owner})));
  }
  const start=searchParams.get('start');
  if(!uuid.test(group)||!validDate(start))throw new RouteError('Confira o grupo e a semana.',400);
  const end=addDays(start,6);
  // Membership and calendar data are read in the same statement. Only the timing projection is selected.
  const rows=await db.all<{handle:string;owner:0|1;self:0|1;availability:string;events:string}>(sql`
   select a.handle,(a.calendar_key=g.owner_id) as owner,(a.calendar_key=${me}) as self,
    (select json_group_array(json_object('date',v.date,'slot',v.slot,'state',v.state))
     from demo_availability v where v.user_id=a.calendar_key and v.date between ${start} and ${end}) as availability,
    (select json_group_array(json_object('date',e.date,'kind',json_extract(e.data,'$.kind'),
      'startTime',json_extract(e.data,'$.startTime'),'duration',json_extract(e.data,'$.duration'),
      'frequency',json_extract(e.data,'$.frequency'),'until',json_extract(e.data,'$.until')))
     from demo_calendar_events e where e.user_id=a.calendar_key and e.date<=${end} and
     (e.date>=${addDays(start,-1)} or (json_extract(e.data,'$.kind')='recurring' and
      (json_extract(e.data,'$.until') is null or json_extract(e.data,'$.until')>=${addDays(start,-1)})))) as events
   from demo_groups g join demo_group_members m on m.group_id=g.id
   join demo_accounts a on a.calendar_key=m.user_id
   where g.id=${group} and a.expires_at>${now}
   and exists (select 1 from demo_group_members viewer join demo_accounts u on u.calendar_key=viewer.user_id
       where viewer.group_id=g.id and viewer.user_id=${me} and u.expires_at>${now})
   order by owner desc,a.handle`);
  if(!rows.length)throw new RouteError('Grupo não encontrado.',404);
  const members:GroupMember[]=rows.map(r=>({handle:r.handle,owner:!!r.owner,self:!!r.self,
    slots:availabilityForWeek(start,JSON.parse(r.availability) as AvailabilityEntry[],JSON.parse(r.events) as CalendarTiming[])}));
  return json({start,members,suggestions:compatiblePeriods(start,members)});
 }catch(error){return routeFailure(error,'Não foi possível carregar a agenda coletiva.');}
}

export async function POST(request:Request){
 try{
  const value=await mutationBody(request);
  if(!value||typeof value!=='object')throw new RouteError('Confira os dados enviados.',400);
  const body=value as Record<string,unknown>;
  const player=await requirePlayer(request);
  const me=player.userId;
  const db=getDb();
  const active=sql`exists (select 1 from demo_accounts a where a.calendar_key=${me} and a.expires_at>${Date.now()})`;
  if(body.action==='create'){
   const id=crypto.randomUUID(),name=groupName(body.name);
   const created=await db.all(sql`insert into demo_groups(id,owner_id,name)
      select ${id},${me},${name} where ${active} and
      (select count(*) from demo_group_members where user_id=${me})<${groupLimit}
      returning id`);
   if(!created.length)throw new RouteError('Limite de grupos atingido ou conta expirada.',409);
   return json({id},201);
  }
  if(body.action==='join'){
   await limitAuth('invite:'+me,20);
   const hash=await digest(joinCode(body.code));
   const rows=await db.all<{group_id:string}>(sql`
    insert into demo_group_members(group_id,user_id)
    select g.id,${me} from demo_groups g join demo_accounts owner on owner.calendar_key=g.owner_id
    where g.invite_hash=${hash} and owner.expires_at>${Date.now()} and ${active}
      and (select count(*) from demo_group_members m join demo_accounts a on a.calendar_key=m.user_id
           where m.group_id=g.id and a.expires_at>${Date.now()})<${memberLimit}
      and (select count(*) from demo_group_members where user_id=${me})<${groupLimit}
    on conflict(group_id,user_id) do nothing returning group_id`);
   if(!rows.length)throw new RouteError('Convite indisponível. Confira o código, se já participa ou se o grupo está cheio.',409);
   return json({id:rows[0].group_id});
  }
  if(body.action==='availability'){
   const {date,start,end,state}=body;
   if(!validDate(date)||typeof start!=='number'||typeof end!=='number'||!Number.isInteger(start)||
      !Number.isInteger(end)||start<0||start>=end||end>48||
      (state!=='free'&&state!=='busy'&&state!=='preferred'&&state!=='unknown')){
    throw new RouteError('Informe um dia e um intervalo de 30 minutos válido.',400);
   }
   if(state==='unknown')await db.run(sql`delete from demo_availability
       where user_id=${me} and date=${date} and slot>=${start} and slot<${end} and ${active}`);
   else await db.run(sql`insert into demo_availability(user_id,date,slot,state)
       select ${me},${date},value,${state} from json_each(${JSON.stringify(Array.from({length:end-start},(_,i)=>start+i))})
       where ${active} on conflict(user_id,date,slot) do update set state=excluded.state`);
   return json({ok:true});
  }

  const group=body.group;
  if(typeof group!=='string'||!uuid.test(group))throw new RouteError('Grupo inválido.',400);
  const owner=sql`id=${group} and owner_id=${me} and ${active}`;
  if(body.action==='invite'){
   const code=randomHex(8);
   const rows=await db.all(sql`update demo_groups set invite_hash=${await digest(code)} where ${owner} returning id`);
   if(!rows.length)throw new RouteError('Só quem criou o grupo pode gerar convites.',403);
   return json({code:code.match(/.{4}/g)!.join('-')});
  }
  if(body.action==='rename'){
   const rows=await db.all(sql`update demo_groups set name=${groupName(body.name)} where ${owner} returning id`);
   if(!rows.length)throw new RouteError('Só quem criou o grupo pode editar seu nome.',403);
   return json({ok:true});
  }
  if(body.action==='delete'){
   const rows=await db.all(sql`delete from demo_groups where ${owner} returning id`);
   if(!rows.length)throw new RouteError('Só quem criou o grupo pode excluí-lo.',403);
   return json({ok:true});
  }
  if(body.action==='remove'||body.action==='leave'){
   const remove=body.action==='remove';
   const handle=body.handle;
   if(remove&&(typeof handle!=='string'||!/^[a-z0-9_]{3,24}$/.test(handle)))throw new RouteError('Membro inválido.',400);
   const target=remove?sql`(select calendar_key from demo_accounts where handle=${handle})`:sql`${me}`;
   const permission=remove?
     sql`exists (select 1 from demo_groups where id=${group} and owner_id=${me})`:
     sql`exists (select 1 from demo_groups where id=${group} and owner_id<>${me})`;
   const rows=await db.all(sql`delete from demo_group_members where group_id=${group} and user_id=${target}
      and user_id<>(select owner_id from demo_groups where id=${group}) and ${permission} and ${active} returning group_id`);
   if(!rows.length)throw new RouteError('Ação indisponível para este grupo ou membro.',403);
   return json({ok:true});
  }
  throw new RouteError('Ação inválida.',400);
 }catch(error){return routeFailure(error,'Não foi possível atualizar a agenda coletiva.');}
}

