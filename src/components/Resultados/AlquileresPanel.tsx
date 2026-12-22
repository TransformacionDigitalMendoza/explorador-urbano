import { useEffect, useState } from 'react';
import { useAlquileres } from '../../state/AlquileresContext';
import { useSeleccion } from '../../state/SeleccionContext';
import { useComercios } from '../../state/ComerciosContext';
import { coincideParcela, type AlquilerUbicado } from '../../utils/alquileres';
import styles from './AlquileresPanel.module.css';

const formato=new Intl.NumberFormat('es-AR',{maximumFractionDigits:2});
function precio(u:AlquilerUbicado){
  const a=u.alquiler;
  return a.price===null?'Consultar precio':`${a.currency||''} ${formato.format(a.price)}`.trim();
}
export function AlquileresPanel(){
  const {estado,error,vinculando,tipo,visibles,enParcela,enfocado,vista,abrirAlquiler,abrirEnParcela,recargar}=useAlquileres();
  const {parcela,abrirComercios,cargandoParcelas}=useSeleccion();
  const {analisisCompetenciaActivo,usosDisponiblesCompetencia}=useComercios();
  const lista=vista==='propiedad'&&enfocado?[enfocado,...enParcela.filter(u=>u.alquiler.id!==enfocado.alquiler.id&&enfocado.parcela&&u.parcela&&coincideParcela(u.parcela,enfocado.parcela))]:vista==='parcela'?enParcela:visibles;
  const haySeleccion=vista==='parcela'||(vista==='propiedad'&&Boolean(enfocado));
  const [limite,setLimite]=useState(30);
  useEffect(()=>setLimite(30),[tipo,enfocado?.alquiler.id,parcela]);
  function analizar(u:AlquilerUbicado){
    if(!u.parcela||cargandoParcelas)return;
    if(!parcela||!coincideParcela(parcela,u.parcela)){
      abrirAlquiler(u.alquiler.id);
      return;
    }
    if(analisisCompetenciaActivo)abrirComercios();
    else document.getElementById('buscar-uso')?.focus();
  }
  return <section className={styles.panel} aria-label="Alquileres disponibles">
    <h3>Alquileres disponibles</h3>
    {estado==='loading'&&<p role="status">Consultando publicaciones y límite de Capital…</p>}
    {estado==='error'&&<><p role="alert">{error}</p><button onClick={recargar}>Reintentar</button></>}
    {estado==='ready'&&<>
      {vinculando&&<p role="status" className={styles.aviso}>Identificando las parcelas de las publicaciones. Los resultados se actualizan automáticamente.</p>}
      {!haySeleccion&&<p className={styles.aviso}>{tipo?`${visibles.length} publicaciones · ${tipo}. Seleccioná una en el mapa o listado para conocer sus usos.`:'Elegí un tipo de propiedad en el selector superior o consultá una parcela del mapa.'}</p>}
      {haySeleccion&&<div className={styles.encabezado}><p>{vista==='parcela'&&!enParcela.length?(vinculando?'Buscando publicaciones para esta parcela…':'No se identificaron alquileres en esta parcela.'):enParcela.length>1?`${enParcela.length} publicaciones en esta parcela`:'Información de la propiedad'}</p>{enfocado&&enParcela.length>1&&<button onClick={abrirEnParcela}>Ver todas</button>}</div>}
      {lista.slice(0,limite).map(u=>{
        const a=u.alquiler, seleccionada=Boolean(u.parcela&&parcela&&coincideParcela(u.parcela,parcela));
        return <article className={styles.tarjeta} key={a.id}>
          <small>{a.propertyType}</small><strong>{a.title}</strong>
          <span className={styles.precio}>{precio(u)}</span>
          {a.address&&<p>{a.address}</p>}
          <div className={styles.datos}><span>Superficie <b>{a.m2===null?'—':formato.format(a.m2)+' m²'}</b></span><span>Cubierta <b>{a.m2Covered===null?'—':formato.format(a.m2Covered)+' m²'}</b></span></div>
          <p className={styles.estado}>{u.parcela?(u.metodo==='domicilio'?'Parcela asociada por domicilio':'Parcela asociada por coordenadas'):vinculando?'Buscando parcela…':'Parcela no identificada; no se puede iniciar el análisis desde esta publicación.'}</p>
          <a className={styles.link} href={a.url} target="_blank" rel="noopener noreferrer">Ver publicación original ↗</a>
          {u.parcela&&!seleccionada&&<button className={styles.btn} disabled={cargandoParcelas} onClick={()=>abrirAlquiler(a.id)}>Seleccionar parcela</button>}
          {seleccionada&&<><p className={styles.aviso}>{analisisCompetenciaActivo?'¿Querés analizar la competencia para el uso seleccionado?':usosDisponiblesCompetencia.length?'¿Querés elegir un uso permitido y analizar la competencia directa?':'Cargando usos o sin usos disponibles para esta parcela.'}</p>
          <button className={styles.btn} disabled={!analisisCompetenciaActivo&&!usosDisponiblesCompetencia.length} onClick={()=>analizar(u)}>{analisisCompetenciaActivo?'Analizar competencia':'Elegir uso permitido'}</button></>}
        </article>;
      })}
      {lista.length>limite&&<button className={styles.btnSec} onClick={()=>setLimite(n=>n+30)}>Mostrar más ({lista.length-limite})</button>}
      {haySeleccion&&tipo&&<button className={styles.btnSec} onClick={()=>document.getElementById('tipo-alquiler')?.focus()}>Cambiar tipo de propiedad</button>}
    </>}
  </section>;
}
