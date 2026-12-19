import { eq } from 'drizzle-orm';
import { getDb } from '../../../../db';
import { demoAuthSessions } from '../../../../db/schema';
import { playerTokenHash,routeFailure,RouteError,sessionCookie } from '../../../../lib/player-server';
import { sameOrigin } from '../../../../lib/storage';

export async function POST(request:Request){
 try{
  if(!sameOrigin(request))throw new RouteError('Origem não autorizada.',403);
  const tokenHash=await playerTokenHash(request);
  if(tokenHash)await getDb().delete(demoAuthSessions).where(eq(demoAuthSessions.tokenHash,tokenHash));
  return Response.json({ok:true},{headers:{'Cache-Control':'no-store','Set-Cookie':sessionCookie('',0)}});
 }catch(e){return routeFailure(e,'Não foi possível sair. Tente novamente.');}
}
