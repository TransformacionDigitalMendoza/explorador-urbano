import { loadEnv, type Plugin } from 'vite';
import { leerAlquileresCapital } from './server/alquileresCapital';

export function alquileresProxy():Plugin {
  let url:string|undefined,token:string|undefined;
  type Respuesta=Awaited<ReturnType<typeof leerAlquileresCapital>>;
  let cache:Respuesta|null=null;
  let expires=0;
  let pendiente:Promise<Respuesta>|null=null;
  async function datos(){
    if(cache&&Date.now()<expires)return cache;
    if(!pendiente){
      pendiente=leerAlquileresCapital(url,token).then(r=>{cache=r;expires=Date.now()+120000;return r;}).finally(()=>{pendiente=null;});
    }
    return pendiente;
  }
  return {
    name:'alquileres-proxy',
    configResolved(config){
      const env=loadEnv(config.mode,config.envDir,'ALQUILERES_');
      url=env.ALQUILERES_FEED_URL;token=env.ALQUILERES_FEED_TOKEN;
    },
    configureServer(server){
      server.middlewares.use('/api/alquileres',async(req,res)=>{
const metodo = (req as typeof req & { method?: string }).method;

if (metodo !== 'GET') {
  res.statusCode = 405;
  res.end();
  return;
}
        res.setHeader('Content-Type','application/json; charset=utf-8');
        try{res.end(JSON.stringify(await datos()));}
        catch(e){console.warn('[Alquileres] Feed:',e instanceof Error?e.message:'Error');res.statusCode=502;res.end(JSON.stringify({error:'Feed no disponible'}));}
      });
    },
    configurePreviewServer(server){
      server.middlewares.use('/api/alquileres',async(req,res)=>{
const metodo = (req as typeof req & { method?: string }).method;

if (metodo !== 'GET') {
  res.statusCode = 405;
  res.end();
  return;
}
        res.setHeader('Content-Type','application/json; charset=utf-8');
        try{res.end(JSON.stringify(await datos()));}
        catch{res.statusCode=502;res.end(JSON.stringify({error:'Feed no disponible'}));}
      });
    },
  };
}
