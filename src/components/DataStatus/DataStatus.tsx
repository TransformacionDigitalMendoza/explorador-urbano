import { useCatalogo, type Recurso } from '../../state/CatalogoContext';
import styles from './DataStatus.module.css';

function Fila<T>({ nombre, recurso, detalle }: { nombre: string; recurso: Recurso<T>; detalle: (d: T) => string }) {
  let texto: string;
  let clase: string;
  if (recurso.status === 'loading') {
    texto = 'Cargando…';
    clase = styles.loading;
  } else if (recurso.status === 'error') {
    texto = `Error: ${recurso.message}`;
    clase = styles.error;
  } else {
    texto = detalle(recurso.data);
    clase = styles.ok;
  }
  return (
    <li className={styles.fila}>
      <span className={styles.nombre}>{nombre}</span>
      <span className={clase}>{texto}</span>
    </li>
  );
}

/** Panel temporal de diagnóstico del Paso 3: se reemplaza por los buscadores reales. */
export function DataStatus() {
  const { usos, tabla, zonas, recargar } = useCatalogo();
  const hayError = [usos, tabla, zonas].some((r) => r.status === 'error');

  return (
    <section className={styles.panel} aria-labelledby="diag-titulo">
      <h2 id="diag-titulo" className={styles.titulo}>
        Estado de los datos
      </h2>
      <ul className={styles.lista} role="status" aria-live="polite">
        <Fila nombre="Usos por zona" recurso={usos} detalle={(d) => `${d.subrubros.length} actividades · ${d.zonaASubrubros.size} zonas`} />
        <Fila nombre="Tabla intermedia" recurso={tabla} detalle={(d) => `${d.actividadAUsos.size} actividades mapeadas`} />
        <Fila nombre="Polígonos de zonas" recurso={zonas} detalle={(d) => `${d.porId.size} zonas`} />
      </ul>
      {hayError && (
        <button type="button" className={styles.reintentar} onClick={recargar}>
          Reintentar
        </button>
      )}
    </section>
  );
}
