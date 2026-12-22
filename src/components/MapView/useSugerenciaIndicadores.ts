import { useEffect } from 'react';
import { Popup, type Map as MapLibreMap } from 'maplibre-gl';
import { bbox, pointOnFeature } from '@turf/turf';
import { useSeleccion } from '../../state/SeleccionContext';
import { useAlquileres } from '../../state/AlquileresContext';
import styles from './SugerenciaIndicadores.module.css';

export function useSugerenciaIndicadores(map:MapLibreMap|null|undefined,reducedMotion:boolean){
  const {parcela,zonaNombre,abrirIndicadores}=useSeleccion();
  const {enParcela,abrirEnParcela}=useAlquileres();
  const cantidad=enParcela.length;
  useEffect(()=>{
    if(!map||!parcela)return;
    const [w,s,e,n]=bbox(parcela);
    if(![w,s,e,n].every(Number.isFinite))return;
    const [lng,lat]=pointOnFeature(parcela).geometry.coordinates;
    if(!Number.isFinite(lng)||!Number.isFinite(lat))return;
    const contenedor=document.createElement('div');contenedor.className=styles.grupo;
    const button=document.createElement('button');button.type='button';button.className=styles.accion;button.textContent='i';
    button.title='Consultar indicadores urbanos';button.setAttribute('aria-label',button.title);
    const consultar=(event:MouseEvent)=>{
      event.stopPropagation();abrirIndicadores();
      // La cámara de volumetría encuadra al recibir el indicador, desde ambos accesos.
      button.classList.add(styles.consultado);
    };
    if(zonaNombre){button.addEventListener('click',consultar);contenedor.appendChild(button);}
    const casa=document.createElement('button');casa.type='button';casa.className=styles.casa;
    casa.textContent='⌂';casa.title=`${cantidad} publicación${cantidad===1?'':'es'} de alquiler disponible${cantidad===1?'':'s'}`;
    casa.setAttribute('aria-label',casa.title);
    const consultarAlquiler=(event:MouseEvent)=>{
      event.stopPropagation();abrirEnParcela();
      map.fitBounds([[w,s],[e,n]],{padding:90,maxZoom:19,duration:reducedMotion?0:700});
    };
    if(cantidad){casa.addEventListener('click',consultarAlquiler);contenedor.appendChild(casa);}
    if(!contenedor.childElementCount)return;
    const popup=new Popup({closeButton:false,closeOnClick:false,closeOnMove:false,focusAfterOpen:false,anchor:'bottom',offset:8,maxWidth:'100px',className:styles.popup}).setLngLat([lng,lat]).setDOMContent(contenedor).addTo(map);
    return()=>{button.removeEventListener('click',consultar);casa.removeEventListener('click',consultarAlquiler);popup.remove();};
  },[map,parcela,zonaNombre,abrirIndicadores,reducedMotion,cantidad,abrirEnParcela]);
}
