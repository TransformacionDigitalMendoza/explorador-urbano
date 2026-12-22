import { leerFeed } from './feed-alquileres.mjs';
import { fetchLimiteCapital } from '../src/api/alquileres';
import { procesarFeed } from '../src/utils/alquileres';

/** El endpoint público entrega únicamente ofertas dentro del polígono municipal
 * (además de los límites de navegación). La planilla completa queda en servidor. */
export async function leerAlquileresCapital(url:string|undefined,token:string|undefined){
  const [feed,limite]=await Promise.all([leerFeed(url,token),fetchLimiteCapital({timeoutMs:30000})]);
  const rows=procesarFeed(feed.rows,limite).map(a=>({
    url:a.url,title:a.title,propertyType:a.propertyType,address:a.address,
    longitude:a.coordenadas[0],latitude:a.coordenadas[1],
    currency:a.currency,price:a.price,m2:a.m2,m2Covered:a.m2Covered,city:a.city,
  }));
  return {rows,limite};
}
