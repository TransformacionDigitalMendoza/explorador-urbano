import { useEffect, useMemo, useRef } from 'react';
import type { Map as MLMap, GeoJSONSource, MapLayerMouseEvent } from 'maplibre-gl';
import type { FeatureCollection, Point, Polygon, MultiPolygon } from 'geojson';
import { useComercios } from '../../state/ComerciosContext';
import { useAlquileres } from '../../state/AlquileresContext';
import { idParcelaAlquiler, type AlquilerUbicado } from '../../utils/alquileres';

const PUNTOS='alquileres-puntos', PARCELAS='alquileres-parcelas';
const FILL='alquileres-parcelas-fill', LINE='alquileres-parcelas-line';
const VACIO:FeatureCollection={type:'FeatureCollection',features:[]};

export function useCapasAlquileres(map:MLMap|null|undefined){
  const {tipo,visibles,abrirAlquiler}=useAlquileres();
  const ultimoEncuadre=useRef<{map:MLMap;tipo:string}|null>(null);
  const {mostrarEnMapa,analisisCompetenciaActivo}=useComercios();
  const ocultar=mostrarEnMapa&&analisisCompetenciaActivo;
  const data=useMemo(()=>{
    const grupos=new Map<string,AlquilerUbicado[]>();
    for(const u of ocultar?[]:visibles){
      const key=u.parcela?'p:'+idParcelaAlquiler(u.parcela):'a:'+u.alquiler.coordenadas.join(',');
      const g=grupos.get(key)??[];g.push(u);grupos.set(key,g);
    }
    const puntos:FeatureCollection<Point>={type:'FeatureCollection',features:[]};
    const parcelas:FeatureCollection<Polygon|MultiPolygon>={type:'FeatureCollection',features:[]};
    for(const [id,us] of grupos){
      const u=us[0];
      const props={id,alquilerId:u.alquiler.id,cantidad:us.length,confirmado:Boolean(u.parcela)};
      puntos.features.push({type:'Feature',properties:props,geometry:{type:'Point',coordinates:u.coordenadas}});
      if(u.parcela)parcelas.features.push({type:'Feature',properties:props,geometry:u.parcela.geometry});
    }
    return {puntos,parcelas,grupos};
  },[visibles,ocultar]);

  useEffect(()=>{
    if(!map)return;
    map.addSource(PUNTOS,{type:'geojson',data:VACIO});
    map.addSource(PARCELAS,{type:'geojson',data:VACIO});
    const antes=map.getLayer('parcela-seleccion-fill')?'parcela-seleccion-fill':undefined;
    map.addLayer({id:FILL,type:'fill',source:PARCELAS,paint:{'fill-color':'#8b5cf6','fill-opacity':0.36}},antes);
    map.addLayer({id:LINE,type:'line',source:PARCELAS,paint:{'line-color':'#6d28d9','line-width':2.8}},antes);
    map.addLayer({id:PUNTOS,type:'circle',source:PUNTOS,paint:{
      'circle-radius':['case',['>',['get','cantidad'],1],10,7],
      'circle-color':['case',['get','confirmado'],'#7c3aed','#ffffff'],
      'circle-stroke-color':['case',['get','confirmado'],'#ffffff','#7c3aed'],
      'circle-stroke-width':2.4,'circle-pitch-alignment':'viewport',
    }});
    return ()=>{
      for(const id of [PUNTOS,LINE,FILL])if(map.getLayer(id))map.removeLayer(id);
      for(const id of [PUNTOS,PARCELAS])if(map.getSource(id))map.removeSource(id);
    };
  },[map]);
  useEffect(()=>{
    if(!map)return;
    (map.getSource(PUNTOS) as GeoJSONSource|undefined)?.setData(data.puntos);
    (map.getSource(PARCELAS) as GeoJSONSource|undefined)?.setData(data.parcelas);
  },[map,data]);

  useEffect(()=>{
    if(!map||ocultar)return;
    if(!tipo){ultimoEncuadre.current=null;return;}
    if(!visibles.length||(ultimoEncuadre.current?.map===map&&ultimoEncuadre.current.tipo===tipo))return;
    ultimoEncuadre.current={map,tipo};
    const lng=visibles.map(u=>u.alquiler.coordenadas[0]),lat=visibles.map(u=>u.alquiler.coordenadas[1]);
    map.fitBounds([[Math.min(...lng),Math.min(...lat)],[Math.max(...lng),Math.max(...lat)]],{padding:80,maxZoom:16,duration:500});
  },[map,tipo,visibles,ocultar]);

  useEffect(()=>{
    if(!map)return;
    function elegir(e:MapLayerMouseEvent){
      const id=String(e.features?.[0]?.properties?.id??'');
      const g=data.grupos.get(id);
      if(g?.length)abrirAlquiler(g[0].alquiler.id);
    }
    function elegirParcela(e:MapLayerMouseEvent){
      const prioritarias=[PUNTOS,'comercios-puntos','comercios-competencia-parcelas-fill','poi-puntos','poi-lineas','poi-poligonos'].filter(id=>Boolean(map?.getLayer(id)));
      if(prioritarias.length&&map?.queryRenderedFeatures(e.point,{layers:prioritarias}).length)return;
      elegir(e);
    }
    const entrar=()=>{map.getCanvas().style.cursor='pointer';};
    const salir=()=>{map.getCanvas().style.cursor='';};
    map.on('click',PUNTOS,elegir);map.on('click',FILL,elegirParcela);
    for(const id of [PUNTOS,FILL]){map.on('mouseenter',id,entrar);map.on('mouseleave',id,salir);}
    return()=>{
      map.off('click',PUNTOS,elegir);map.off('click',FILL,elegirParcela);
      for(const id of [PUNTOS,FILL]){map.off('mouseenter',id,entrar);map.off('mouseleave',id,salir);}
    };
  },[map,data,abrirAlquiler]);
}
