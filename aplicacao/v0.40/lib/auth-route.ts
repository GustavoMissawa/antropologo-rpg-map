import { eq,sql } from 'drizzle-orm';
import { getDb } from '../db';
import { demoAccounts,demoAuthSessions,demoFirstSteps } from '../db/schema';
import { parseCredentials,randomHex,hashPassword,digest,constantTimeEqual } from './demo-auth';
import { nextDemoReset } from './demo-expiry';
import { cleanupDemo,limitAuth,mutationBody,RouteError,routeFailure,sessionCookie } from './player-server';
export async function authenticate(request:Request,register:boolean){try{
 const body=await mutationBody(request);let credentials;try{credentials=parseCredentials(body);}catch(e){throw new RouteError((e as Error).message,400);}
 await cleanupDemo();
 const {handle,password}=credentials;
 await limitAuth('handle:'+handle,12);
 const ip=request.headers.get('cf-connecting-ip');if(ip)await limitAuth('ip:'+await digest(ip),40);
 const db=getDb();const account=await db.select().from(demoAccounts).where(eq(demoAccounts.handle,handle)).get();
 const salt=account?.passwordSalt||randomHex(16);const passwordHash=await hashPassword(password,salt);
 const token=randomHex();const tokenHash=await digest(token);let expiresAt:number;
 if(register){
  const now=Date.now();
  await cleanupDemo(now);
  if(account && account.expiresAt>now)throw new RouteError('Este @ já está em uso. Escolha outro ou entre com sua senha.',409);
  expiresAt=nextDemoReset(now);
  const calendarKey=crypto.randomUUID();
  try{
   await db.batch([
    db.insert(demoAccounts).values({handle,calendarKey,passwordHash,passwordSalt:salt,createdAt:now,expiresAt}),
    db.insert(demoAuthSessions).values({tokenHash,handle,expiresAt}),
    db.insert(demoFirstSteps).values({userId:calendarKey}),
   ]);
  }
  catch(error){if((await db.select({handle:demoAccounts.handle}).from(demoAccounts).where(eq(demoAccounts.handle,handle)).get()))throw new RouteError('Este @ já está em uso. Escolha outro ou entre com sua senha.',409);throw error;}
 }else{
  if(!account||account.expiresAt<=Date.now()||!constantTimeEqual(passwordHash,account.passwordHash))throw new RouteError('@ ou senha incorretos, ou conta de teste expirada.',401);
  expiresAt=account.expiresAt;
  const issued=await db.all(sql`
   insert into demo_auth_sessions(token_hash, handle, expires_at)
   select ${tokenHash}, handle, expires_at from demo_accounts
   where calendar_key=${account.calendarKey} and expires_at>${Date.now()}
   returning token_hash
  `);
  if(!issued.length)throw new RouteError('@ ou senha incorretos, ou conta de teste expirada.',401);
 }
 if(expiresAt<=Date.now())throw new RouteError('A conta de teste expirou à meia-noite. Tente novamente.',401);
 return Response.json({user:{handle,expiresAt}},{status:register?201:200,headers:{'Cache-Control':'no-store','Set-Cookie':sessionCookie(token,expiresAt)}});
}catch(e){return routeFailure(e,'Não foi possível entrar agora. Tente novamente.');}}
