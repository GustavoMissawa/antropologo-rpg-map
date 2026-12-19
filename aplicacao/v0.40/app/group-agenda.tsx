'use client';

import {useEffect,useState,type FormEvent} from 'react';
import {addDays,formatDate,todayKey} from '../lib/schedule';
import {ApiError,requestJson} from '../lib/browser-request';
import {AVAILABILITY_LABELS,availableCount,slotTime,SLOTS_PER_DAY,type GroupInfo,type GroupCalendar} from '../lib/group-availability';

const endpoint='/api/agenda/groups';
const mutate=(value:Record<string,unknown>)=>requestJson<{id?:string;code?:string}>(endpoint,{method:'POST',value});

function AvailabilityForm({date,disabled,onSave}:{date:string;disabled:boolean;onSave:(value:Record<string,unknown>)=>void}){
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const data=new FormData(event.currentTarget);
  const slot=(name:string)=>{
   const [hours,minutes]=String(data.get(name)).split(':').map(Number);
   return hours*2+minutes/30;
  };
  onSave({action:'availability',date:data.get('date'),start:slot('start'),end:data.get('end')==='00:00'?48:slot('end'),state:data.get('state')});
 }
 return <form className="calendar-panel group-panel" onSubmit={submit}>
  <h2>Minha disponibilidade</h2>
  <p>Suas sessões já contam como ocupadas. Marque aqui apenas os horários que deseja declarar.</p>
  <div className="group-fields">
   <label className="form-label">Data<input type="date" name="date" required defaultValue={date}/></label>
   <label className="form-label">Início<input type="time" name="start" required step={1800} defaultValue="19:00"/></label>
   <label className="form-label">Fim<input type="time" name="end" required step={1800} defaultValue="21:00"/></label>
   <label className="form-label">Disponibilidade<select name="state" defaultValue="free">
    {Object.entries(AVAILABILITY_LABELS).map(([key,label])=><option key={key} value={key}>{label}</option>)}
   </select></label>
  </div>
  <p className="muted">Use blocos de 30 minutos no horário de Brasília. Fim às 00h00 encerra o dia escolhido.</p>
  <button className="button secondary" disabled={disabled}>Salvar disponibilidade</button>
 </form>;
}

function CollectiveCalendar({calendar,day,onDay}:{calendar:GroupCalendar;day:number;onDay:(day:number)=>void}){
 const [selected,setSelected]=useState(38);
 const count=calendar.members.length, offset=day*SLOTS_PER_DAY;
 return <>
  <div className="group-days" role="group" aria-label="Dia da agenda coletiva">
   {Array.from({length:7},(_,i)=>{
    const date=addDays(calendar.start,i);
    return <button key={date} className="button secondary" aria-pressed={i===day} onClick={()=>onDay(i)}>
     {formatDate(date,{weekday:'short',day:'numeric',month:'numeric'})}
    </button>;
   })}
  </div>
  <p>{formatDate(addDays(calendar.start,day),{weekday:'long',day:'numeric',month:'long'})} · {count} {count===1?'participante':'participantes'}</p>
  <div className="group-slots">
   {Array.from({length:SLOTS_PER_DAY},(_,i)=>{
    const total=availableCount(calendar.members,offset+i);
    const all=count>0&&total===count;
    return <button key={i} type="button" className="group-slot" data-all={all} aria-pressed={selected===i}
     aria-label={slotTime(i)+', '+total+' de '+count+' disponíveis'+(all?', todos disponíveis':'')} onClick={()=>setSelected(i)}>
     <time>{slotTime(i)}</time><span>{total}/{count}{all?' · Todos':''}</span>
    </button>;
   })}
  </div>
  <h3>Participantes às {slotTime(selected)}</h3>
  <ul className="group-members">{calendar.members.map(person=>{
   const state=person.slots[offset+selected];
   return <li key={person.handle}><span>@{person.handle}{person.owner?' · Proprietário':''}</span>
    <span data-state={state}>{AVAILABILITY_LABELS[state]}</span></li>;
  })}</ul>
  <h3>Sugestões de sessão</h3>
  {calendar.suggestions.length?<ul className="group-suggestions">{calendar.suggestions.map(period=>{
   const endDay=Math.floor(period.end/SLOTS_PER_DAY);
   return <li key={period.date+period.start}>
    <strong>{formatDate(period.date,{weekday:'short',day:'numeric',month:'short'})}</strong> · {slotTime(period.start)}–{slotTime(period.end)}
    {endDay>0?' ('+formatDate(addDays(period.date,endDay),{weekday:'short',day:'numeric',month:'short'})+')':''}
    {period.preferred?' · inclui horários preferenciais':''}
   </li>;
  })}</ul>:<p>Sem períodos de pelo menos duas horas com todos disponíveis nesta semana.</p>}
 </>;
}

export function GroupAgenda({refreshAuth}:{refreshAuth:()=>Promise<void>}){
 const today=todayKey();
 const [start,setStart]=useState(today),[day,setDay]=useState(0),[group,setGroup]=useState('');
 const [groups,setGroups]=useState<GroupInfo[]>([]),[calendar,setCalendar]=useState<GroupCalendar|null>(null);
 const [version,setVersion]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [notice,setNotice]=useState(''),[invite,setInvite]=useState(''),[confirm,setConfirm]=useState(false);
 useEffect(()=>{
  let stale=false;
  requestJson<GroupInfo[]>(endpoint).then(result=>{
   if(stale)return;
   setGroups(result);
   setGroup(current=>result.some(item=>item.id===current)?current:result[0]?.id??'');
  }).catch(e=>{if(!stale)setError(e.message);});
  return ()=>{stale=true;};
 },[version]);
 useEffect(()=>{
  if(!group)return;
  let stale=false, fetching=false;
  const load=()=>{
   if(document.hidden||fetching)return;
   fetching=true;
   requestJson<GroupCalendar>(endpoint+'?'+new URLSearchParams({group,start})).then(value=>{
    if(!stale)setCalendar(value);
   }).catch(e=>{if(!stale){setCalendar(null);setError(e.message);}}).finally(()=>{fetching=false;});
  };
  load();
  window.addEventListener('focus',load);
  document.addEventListener('visibilitychange',load);
  const interval=setInterval(load,30_000);
  return ()=>{stale=true;clearInterval(interval);window.removeEventListener('focus',load);document.removeEventListener('visibilitychange',load);};
 },[group,start,version]);

 const current=groups.find(item=>item.id===group);
 function choose(id:string){
  setCalendar(null);setGroup(id);setInvite('');setConfirm(false);setError('');
 }
 async function act(payload:Record<string,unknown>, success:string){
  setBusy(true);setError('');setNotice('');
  try{
   const result=await mutate(payload);
   if(result.id)choose(result.id);
   if(result.code)setInvite(result.code);
   if(payload.action==='delete'||payload.action==='leave')choose('');
   setConfirm(false);setNotice(success);setVersion(n=>n+1);
  }catch(e){
   setError((e as Error).message);
   if(e instanceof ApiError&&e.status===401)await refreshAuth();
  }finally{setBusy(false);}
 }
 function form(event:FormEvent<HTMLFormElement>,field:string,action:string,success:string){
  event.preventDefault();
  const value=new FormData(event.currentTarget).get(field);
  void act({action,[field]:value,group},success);
 }
 function week(delta:number){
  const next=addDays(start,delta);
  if(next<'2000-01-01'||next>'2100-12-25')return;
  setCalendar(null);setStart(next);
 }

 return <div className="group-agenda">
  <section className="calendar-panel group-panel" aria-label="Grupos de RPG">
   <h2>Grupos de RPG</h2>
   <div className="group-actions">
    <form onSubmit={e=>form(e,'name','create','Grupo criado.')}>
     <label className="form-label">Nome do novo grupo<input name="name" maxLength={80} required/></label>
     <button className="button primary" disabled={busy}>Criar grupo</button>
    </form>
    <form onSubmit={e=>form(e,'code','join','Você entrou no grupo.')}>
     <label className="form-label">Código de convite<input name="code" maxLength={19} autoComplete="off" required/></label>
     <button className="button secondary" disabled={busy}>Entrar no grupo</button>
    </form>
   </div>
   {error&&<p className="form-error" role="alert">{error} <button className="text-button" onClick={()=>{setError('');setVersion(n=>n+1);}}>Atualizar</button></p>}
   {notice&&<p role="status">{notice}</p>}
   {!!groups.length&&<label className="form-label">Grupo selecionado<select value={group} onChange={e=>choose(e.target.value)}>
    {groups.map(item=><option key={item.id} value={item.id}>{item.name} ({item.memberCount})</option>)}
   </select></label>}
   {current?.owner&&<details key={group}>
    <summary>Gerenciar grupo</summary>
    <div className="group-actions">
     <form onSubmit={e=>form(e,'name','rename','Nome atualizado.')}>
      <label className="form-label">Nome do grupo<input name="name" defaultValue={current.name} maxLength={80} required/></label>
      <button className="button secondary" disabled={busy}>Renomear</button>
     </form>
     <div>
      <button className="button secondary" disabled={busy} onClick={()=>void act({action:'invite',group},'Convite gerado. Cada novo código substitui o anterior.')}>Gerar convite</button>
      {invite&&<p><output aria-label="Código gerado">{invite}</output></p>}
     </div>
    </div>
    {calendar?.members.filter(person=>!person.owner).map(person=><div className="group-member-manage" key={person.handle}>
     <span>@{person.handle}</span><button className="button secondary" disabled={busy}
      aria-label={'Remover @'+person.handle} onClick={()=>void act({action:'remove',group,handle:person.handle},'Membro removido.')}>Remover</button>
    </div>)}
   </details>}
   {current&&(confirm?<div className="group-confirm"><p>{current.owner?'Excluir o grupo e encerrar seu convite?':'Sair deste grupo?'}</p>
    <button className="button danger" disabled={busy} onClick={()=>void act({action:current.owner?'delete':'leave',group},current.owner?'Grupo excluído.':'Você saiu do grupo.')}>Confirmar</button>
    <button className="button secondary" onClick={()=>setConfirm(false)}>Cancelar</button></div>:
    <button className="text-button" onClick={()=>setConfirm(true)}>{current.owner?'Excluir grupo':'Sair do grupo'}</button>)}
  </section>
  <AvailabilityForm key={addDays(start,day)} date={addDays(start,day)} disabled={busy}
   onSave={value=>void act(value,'Disponibilidade atualizada.')}/>
  {current&&<section className="calendar-panel group-panel" aria-label="Calendário coletivo">
   <div className="group-week"><h2>Calendário coletivo</h2><div>
    <button className="button secondary" aria-label="Semana anterior" onClick={()=>week(-7)}>Anterior</button>
    <button className="button secondary" aria-label="Próxima semana" onClick={()=>week(7)}>Próxima</button>
   </div></div>
   <p>{formatDate(start)} a {formatDate(addDays(start,6))} · Horário de Brasília</p>
   {calendar?<CollectiveCalendar calendar={calendar} day={day} onDay={setDay}/>:!error&&<p role="status">Carregando a semana…</p>}
  </section>}
 </div>;
}
