import { useAlquileres } from '../../state/AlquileresContext';
import styles from './SelectorAlquileres.module.css';

export function SelectorAlquileres(){
  const {tipo,tipos,elegirTipo,estado,recargar,error}=useAlquileres();
  return <div className={styles.campo}>
    <label htmlFor="tipo-alquiler">Alquileres disponibles</label>
    <select id="tipo-alquiler" value={tipo} onChange={e=>elegirTipo(e.target.value)} disabled={estado!=='ready'}>
      <option value="">{estado==='loading'?'Cargando alquileres…':estado==='error'?'Feed no disponible':tipos.length?'Tipo de propiedad':'Sin ofertas en Capital'}</option>
      {tipos.map(t=><option key={t} value={t}>{t}</option>)}
    </select>
    {estado==='error'&&<button type="button" className={styles.retry} title={error??''} onClick={recargar}>Reintentar</button>}
  </div>;
}
