const CAMPOS=['url','title','propertyType','address','latitude','longitude','currency','price','m2','m2Covered','city'];
export async function leerFeed(url,token){
  if(!url||!token)throw new Error('Falta configurar ALQUILERES_FEED_URL o ALQUILERES_FEED_TOKEN.');
  const u=new URL(url);
  if(u.protocol!=='https:'||u.hostname!=='script.google.com'||!/^\/macros\/s\/[^/]+\/exec$/.test(u.pathname))throw new Error('URL de Apps Script inválida. Utilizá la URL publicada /exec.');
  u.search='';
  u.searchParams.set('token',token);
  const r=await fetch(u,{redirect:'follow',signal:AbortSignal.timeout(45000),headers:{Accept:'application/json'}});
  if(!r.ok)throw new Error('Apps Script no respondió correctamente.');
  const data=await r.json();
  if(!data||data.error||!Array.isArray(data.rows))throw new Error('Apps Script rechazó la consulta o devolvió un feed inválido.');
  return {rows:data.rows.filter(x=>x&&typeof x==='object').map(row=>Object.fromEntries(CAMPOS.map(c=>[c,row[c]??null])))};
}
