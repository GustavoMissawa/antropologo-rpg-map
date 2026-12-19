import {nextDemoReset} from '../lib/demo-expiry';
import {cleanupDemo} from '../lib/player-server';
import {GET as groups,POST as groupAction} from '../app/api/agenda/groups/route';
// Shared route assertions. The Node test uses an isolated SQLite adapter;
// running these in a local Worker remains a separate runtime validation.
import { eq } from 'drizzle-orm';
import { getDb } from '../db';
import { demoAccounts,demoAuthSessions,demoCalendarEvents,demoFirstSteps,demoGroupMembers,demoGroups,demoAvailability } from '../db/schema';
import { POST as register } from '../app/api/auth/register/route';
import { POST as login } from '../app/api/auth/login/route';
import { POST as logout } from '../app/api/auth/logout/route';
import { GET as auth } from '../app/api/auth/session/route';
import { GET as readFirstSteps, POST as updateFirstSteps } from '../app/api/auth/first-steps/route';
import { GET as list,POST as create } from '../app/api/sessions/route';
import { PUT as edit,DELETE as remove } from '../app/api/sessions/[id]/route';
import { GET as rules,PUT as changeRules } from '../app/api/rules/route';
import { GET as library,POST as uploadPdf } from '../app/api/library/route';
import { GET as privatePdf,DELETE as deletePdf } from '../app/api/library/[id]/route';
import { GET as oldProfile } from '../app/api/profile/route';
import { randomHex } from '../lib/demo-auth';
export async function runAuthChecks(){
 const checks:string[]=[];const handles:string[]=[];
 function check(ok:unknown,message:string){if(!ok)throw new Error(message);checks.push(message);}
 const request=(path:string,method='GET',body?:unknown,cookie='',origin='https://qa.local')=>new Request('https://qa.local'+path,{method,headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:body===undefined?undefined:JSON.stringify(body)});
 const credentials=(suffix:string)=>({handle:'qa_'+randomHex(4)+suffix,password:randomHex(16)});
 const one={title:'QA one-shot',kind:'one-shot',date:'2026-10-24',startTime:'19:00',duration:180,location:'Mesa de teste',description:''};
 const db=getDb();
 try{
  check(rules().status===200,'Regras de demonstração acessíveis sem login');
  check((await library().json() as any[]).length===0,'Biblioteca pública não expõe arquivos da publicação privada');
  check(changeRules().status===410&&uploadPdf().status===410&&deletePdf().status===410,'Visitantes não persistem alterações de regras e PDFs');
  check(privatePdf().status===404&&oldProfile().status===410,'Endpoints antigos não expõem PDFs e perfis privados');
  const cutover=Date.now(), live=credentials('live'), expired=credentials('expired');
  handles.push(live.handle,expired.handle);
  await db.insert(demoAccounts).values([live,expired].map((item,i)=>({
   handle:item.handle,calendarKey:crypto.randomUUID(),passwordHash:randomHex(),passwordSalt:randomHex(16),
   createdAt:cutover-1_000,expiresAt:cutover+(i===0?60_000:-1),
  })));
  const liveToken=randomHex(),expiredToken=randomHex();
  await db.insert(demoAuthSessions).values([
   {handle:live.handle,tokenHash:liveToken,expiresAt:cutover+60_000},
   {handle:expired.handle,tokenHash:expiredToken,expiresAt:cutover-1},
  ]);
  await Promise.all([cleanupDemo(cutover),cleanupDemo(cutover)]);
  const migrated=await db.select().from(demoAccounts).where(eq(demoAccounts.handle,live.handle)).get();
  const migratedToken=await db.select().from(demoAuthSessions).where(eq(demoAuthSessions.tokenHash,liveToken)).get();
  check(migrated?.expiresAt===nextDemoReset(cutover)&&migratedToken?.expiresAt===nextDemoReset(cutover),'A migração concorrente estende a conta e a sessão ainda válidas');
  check(!(await db.select().from(demoAccounts).where(eq(demoAccounts.handle,expired.handle)).get()),'A migração não restaura contas expiradas');
  check((await list(request('/api/sessions'))).status===401,'Agenda exige login próprio, mesmo sem autenticação Sites');
  const spoofed=request('/api/sessions');spoofed.headers.set('oai-authenticated-user-id','local-preview');check((await list(spoofed)).status===401,'Cabeçalho externo não substitui a sessão da conta');
  check((await register(request('/api/auth/register','POST',{handle:'ab',password:'short'}))).status===400,'Valida @ e tamanho da senha');
  const a=credentials('a');handles.push(a.handle);const res=await register(request('/api/auth/register','POST',a));const created=await res.json() as any;const cookieA=res.headers.get('set-cookie')?.split(';')[0]||'';
  check(res.status===201&&created.user.handle===a.handle,'Cria conta com @ único e senha escolhida');
  check(/HttpOnly/.test(res.headers.get('set-cookie')||'')&&/SameSite=Lax/.test(res.headers.get('set-cookie')||''),'Cookie protege o token da sessão');
  check(created.user.expiresAt===nextDemoReset(),'Conta expira à meia-noite de São Paulo');
  const stored=await db.select().from(demoAccounts).where(eq(demoAccounts.handle,a.handle)).get();check(stored&&stored.passwordHash!==a.password&&stored.passwordHash.length===64&&stored.passwordSalt.length===32,'Senha usa hash com salt e nunca texto puro');
  check((await register(request('/api/auth/register','POST',{...a,handle:'@'+a.handle.toUpperCase()}))).status===409,'Mesmo @ com outra capitalização é recusado');
  check((await login(request('/api/auth/login','POST',{...a,password:'senha_errada'}))).status===401,'Senha incorreta não autentica');
  const relog=await login(request('/api/auth/login','POST',{...a,handle:'@'+a.handle.toUpperCase()}));const cookieA2=relog.headers.get('set-cookie')?.split(';')[0]||'';check(relog.status===200&&(await relog.json() as any).user.expiresAt===created.user.expiresAt,'Login normaliza @ e não prolonga a expiração');
  const stepsPath='/api/auth/first-steps';
  const enrollment=async(cookie:string)=>(await (await readFirstSteps(request(stepsPath,'GET',undefined,cookie))).json() as any).progress;
  const advance=(action:string,cookie=cookieA,origin='https://qa.local')=>updateFirstSteps(request(stepsPath,'POST',{...created.user,action},cookie,origin));
  check((await readFirstSteps(request(stepsPath))).status===401,'Primeiros Passos exige cookie da conta');
  check((await enrollment(cookieA)).settings==='pending','Cadastro real cria progresso pendente');
  check((await advance('systems-presented')).status===200&&(await enrollment(cookieA)).systems==='pending','Sistemas espera o fechamento de Configurações');
  check((await advance('invalid')).status===400&&(await advance('settings-opened',cookieA,'https://outside.local')).status===403,'Progresso rejeita ação inválida e origem externa');
  await advance('settings-opened');
  await advance('settings-closed');
  const claims=await Promise.all([advance('systems-presented'),advance('systems-presented',cookieA2)]);
  const claimed=await Promise.all(claims.map(result=>result.json() as Promise<{changed:boolean}>));
  check(claimed.filter(result=>result.changed).length===1,'Duas sessões disputam um único destaque de Sistemas');
  check((await enrollment(cookieA2)).systems==='presented','A outra sessão lê o destaque gravado para a mesma conta');
  await advance('systems-visited');
  await advance('disk-used');
  await advance('disk-presented');
  const progress=await enrollment(cookieA2);
  check(progress.settings==='completed'&&progress.systems==='completed'&&progress.disk==='discovered','Uso espontâneo do disco elimina o destaque e persiste em outro login');
  const made=await create(request('/api/sessions','POST',one,cookieA));const event=await made.json() as any;check(made.status===201&&event.title===one.title,'Cria evento one-shot para a conta');
  const series=await create(request('/api/sessions','POST',{...one,title:'QA recorrente',kind:'recurring',frequency:'weekly',until:'2026-11-24'},cookieA));check(series.status===201,'Cria série recorrente para a conta');
  check((await (await list(request('/api/sessions','GET',undefined,cookieA2))).json() as any[]).length===2,'Calendário reaparece ao entrar novamente');
  const b=credentials('b');handles.push(b.handle);const rb=await register(request('/api/auth/register','POST',b));const cookieB=rb.headers.get('set-cookie')?.split(';')[0]||'';
  check((await advance('settings-opened',cookieB)).status===409&&(await enrollment(cookieB)).settings==='pending','Uma alteração pendente não atravessa contas');
  const oldAccount=await db.select().from(demoAccounts).where(eq(demoAccounts.handle,b.handle)).get();
  await db.delete(demoFirstSteps).where(eq(demoFirstSteps.userId,oldAccount!.calendarKey));
  const oldLogin=await login(request('/api/auth/login','POST',b));
  const oldCookie=oldLogin.headers.get('set-cookie')?.split(';')[0]||'';
  check(oldLogin.status===200&&await enrollment(oldCookie)===null,'Conta criada antes da atualização entra sem receber integração');
  check((await (await list(request('/api/sessions','GET',undefined,cookieB))).json() as any[]).length===0,'Outra conta não vê eventos alheios');
  const params={params:Promise.resolve({id:event.id})};check((await edit(request('/api/sessions/'+event.id,'PUT',{...one,title:'Tentativa alheia'},cookieB),params)).status===404,'Outra conta não edita evento alheio');
  check((await remove(request('/api/sessions/'+event.id,'DELETE',undefined,cookieB),params)).status===404,'Outra conta não exclui evento alheio');
  check((await edit(request('/api/sessions/'+event.id,'PUT',{...one,title:'Revisada'},cookieA),params)).status===200,'Titular pode editar seu evento');
  check((await create(request('/api/sessions','POST',one,cookieA,'https://outside.local'))).status===403,'Recusa alteração originada de outro site');
  const endpoint='/api/agenda/groups';
  const group=(cookie:string,body:unknown, origin='https://qa.local')=>groupAction(request(endpoint,'POST',body,cookie,origin));
  const collective=(cookie:string,id:string,start='2026-11-17')=>groups(request(endpoint+'?group='+id+'&start='+start,'GET',undefined,cookie));
  const ownerGroup=await group(cookieA,{action:'create',name:'Mesa de teste'});
  const {id}=await ownerGroup.json() as any;
  check(ownerGroup.status===201&&id,'Cria grupo com vínculo de proprietário');
  check((await collective(cookieB,id)).status===404,'Calendário coletivo exige participação no grupo');
  check((await group(cookieB,{action:'invite',group:id})).status===403,'Pessoa de fora não gera convite');
  const invite=await group(cookieA,{action:'invite',group:id});
  const {code}=await invite.json() as any;
  check(invite.status===200&&code,'Gera convite para o proprietário');
  const joins=await Promise.all([group(cookieB,{action:'join',code}),group(cookieB,{action:'join',code})]);
  check(joins.map(result=>result.status).sort().join(',')==='200,409','Entrada concorrente cria uma única associação');
  check((await group(cookieB,{action:'rename',group:id,name:'Inválido'})).status===403,'Membro não gerencia o grupo');
  const other=await group(cookieB,{action:'create',name:'Outra mesa'});
  check(other.status===201&&(await (await groups(request(endpoint,'GET',undefined,cookieB))).json() as any[]).length===2,'Uma conta participa de vários grupos');
  check((await group(cookieB,{action:'join',code:'código inválido'})).status===400,'Rejeita código inválido');
  check((await group(cookieB,{action:'create',name:'Externo'},'https://outside.local')).status===403,'Valida a origem das mutações');

  await create(request('/api/sessions','POST',{...one,date:'2026-11-17',startTime:'19:15',duration:60,
   kind:'recurring',frequency:'weekly',until:'2026-11-24',location:'local exclusivo',description:'segredo da agenda'},cookieA));
  const vote=(cookie:string,state:string)=>group(cookie,{action:'availability',date:'2026-11-24',start:36,end:46,state});
  check((await vote(cookieA,'preferred')).status===200&&(await vote(cookieB,'free')).status===200,'Grava os estados da própria agenda');
  const shared=await collective(cookieB,id,'2026-11-24');
  const raw=await shared.text();
  const week=JSON.parse(raw);
  check(!raw.includes('segredo da agenda')&&!raw.includes('local exclusivo')&&!raw.includes(one.title),'A API coletiva nunca envia detalhes privados');
  check(week.members[0].slots[38]==='busy'&&week.members[0].slots[42]==='preferred'&&week.members[1].slots[37]==='free'&&week.members[1].slots[0]==='unknown','Recorrência ocupa blocos e preserva os quatro estados');
  check(week.suggestions.some((v:any)=>v.start===41&&v.end===46),'Sugere intervalos contínuos de pelo menos duas horas');
  const change=await create(request('/api/sessions','POST',{...one,date:'2026-11-24',startTime:'21:00',duration:60},cookieB));
  check(change.status===201&&(await (await collective(cookieA,id,'2026-11-24')).json() as any).suggestions.length===0,'Nova sessão reflete na agenda coletiva sem redigitação');
  const rotated=await group(cookieA,{action:'invite',group:id});
  check(rotated.status===200,'Proprietário pode rotacionar convite');
  check((await group(cookieB,{action:'leave',group:id})).status===200&&(await collective(cookieB,id)).status===404,'Sair do grupo revoga o acesso');
  check((await group(cookieB,{action:'join',code})).status===409,'Rotação revoga o código anterior');
  check((await group(cookieB,{action:'join',code:(await rotated.json() as any).code})).status===200,'Membro pode voltar com o novo convite');

  check((await logout(request('/api/auth/logout','POST',undefined,cookieA))).status===200,'Sair encerra somente a sessão usada');
  check((await (await auth(request('/api/auth/session','GET',undefined,cookieA))).json() as any).user===null,'Cookie revogado deixa de autenticar');
  check((await (await auth(request('/api/auth/session','GET',undefined,cookieA2))).json() as any).user?.handle===a.handle,'Outra sessão continua ativa');
  const again=await login(request('/api/auth/login','POST',a));
  const againCookie=again.headers.get('set-cookie')?.split(';')[0]||'';
  check(again.status===200&&(await (await list(request('/api/sessions','GET',undefined,againCookie))).json() as any[]).length>=2,'Novo login recupera agenda após sair');
  check((await collective(againCookie,id)).status===200,'Novo login preserva o grupo');

  const originalNow=Date.now;
  try {
   Date.now=()=>created.user.expiresAt-1;
   check((await list(request('/api/sessions','GET',undefined,againCookie))).status===200,'Conta permanece ativa no último milissegundo do dia');
   Date.now=()=>created.user.expiresAt;
   await cleanupDemo();
   check(!(await db.select().from(demoAccounts).where(eq(demoAccounts.handle,a.handle)).get())&&
     !(await db.select().from(demoCalendarEvents).where(eq(demoCalendarEvents.userId,stored!.calendarKey)).get())&&
     !(await db.select().from(demoAuthSessions).where(eq(demoAuthSessions.handle,a.handle)).get())&&
     !(await db.select().from(demoFirstSteps).where(eq(demoFirstSteps.userId,stored!.calendarKey)).get()),'Limpeza à meia-noite remove conta, agenda e autenticação sem requisição');
   check(!(await db.select().from(demoGroups).where(eq(demoGroups.ownerId,stored!.calendarKey)).get())&&
     !(await db.select().from(demoGroupMembers).where(eq(demoGroupMembers.groupId,id)).get())&&
     !(await db.select().from(demoAvailability).where(eq(demoAvailability.userId,stored!.calendarKey)).get()),'Limpeza em cascata remove grupos, convites, membros e disponibilidade');
   check((await list(request('/api/sessions','GET',undefined,againCookie))).status===401,'Sessões anteriores ao reset ficam inválidas');
   const reuse=await register(request('/api/auth/register','POST',a));
   const reusedCookie=reuse.headers.get('set-cookie')?.split(';')[0]||'';
   check(reuse.status===201&&(await (await list(request('/api/sessions','GET',undefined,reusedCookie))).json() as any[]).length===0,'O mesmo @ pode ser cadastrado no novo dia sem herdar dados');
  }finally{Date.now=originalNow;}
  const concurrent=credentials('race');handles.push(concurrent.handle);const racing=await Promise.all([register(request('/api/auth/register','POST',concurrent)),register(request('/api/auth/register','POST',concurrent))]);check(racing.map(r=>r.status).sort().join(',')==='201,409','Cadastro simultâneo mantém @ globalmente único');
  const brute=credentials('limit');for(let i=0;i<12;i++)await login(request('/api/auth/login','POST',brute));check((await login(request('/api/auth/login','POST',brute))).status===429,'Limita tentativas repetidas de senha');
  return checks;
 }finally{for(const handle of handles)await db.delete(demoAccounts).where(eq(demoAccounts.handle,handle));}
}
