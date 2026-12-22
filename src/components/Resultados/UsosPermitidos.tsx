
import { useMemo } from 'react';

import { useCatalogo } from '../../state/CatalogoContext';
import { useSeleccion } from '../../state/SeleccionContext';

import styles from './Resultados.module.css';

export function UsosPermitidos() {
  const { usos } = useCatalogo();

  const {
    zonaNombre,
    subrubroKey,
  } = useSeleccion();

  const resultado = useMemo(() => {
    const permitidos: {
      key: string;
      nombre: string;
    }[] = [];

    const condicionados = new Map<
      string,
      { key: string; nombre: string }[]
    >();

    if (!zonaNombre || usos.status !== 'ready') {
      return { permitidos, condicionados };
    }

    const keys =
      usos.data.zonaASubrubros.get(zonaNombre) ??
      new Set<string>();

    for (const actividad of usos.data.subrubros) {

      if (!keys.has(actividad.key)) continue;

      const valorKey =
        `${zonaNombre}|||${actividad.key}`;

      const condicion = (
        usos.data.zonaSubrubroValor.get(valorKey) ??
        'SI'
      ).trim();

      const item = {
        key: actividad.key,
        nombre: actividad.subrubro,
      };

      if (condicion.toUpperCase() === 'SI') {
        permitidos.push(item);
      } else {

        if (!condicionados.has(condicion)) {
          condicionados.set(condicion, []);
        }

        condicionados.get(condicion)!.push(item);
      }
    }

    return { permitidos, condicionados };

  }, [usos, zonaNombre]);

  if (!zonaNombre) return null;

  if (usos.status === 'loading') {
    return (
      <p className={styles.mensaje}>
        Cargando usos permitidos...
      </p>
    );
  }

  if (usos.status === 'error') {
    return (
      <p className={styles.error} role="alert">
        {usos.message}
      </p>
    );
  }

  const totalCondicionados = Array.from(
    resultado.condicionados.values(),
  ).reduce(
    (total, actividades) =>
      total + actividades.length,
    0,
  );

  const total =
    resultado.permitidos.length +
    totalCondicionados;

  return (
    <section className={styles.tarjeta}>

      <div className={styles.tarjetaHeader}>
        <h3>Usos permitidos</h3>

        <span className={styles.badge}>
          {total}
        </span>
      </div>

      <div className={styles.resumenUsos}>

        <span className={styles.textoVerde}>
          ✓ {resultado.permitidos.length}
          {' '}sin condiciones
        </span>

        <span className={styles.textoNaranja}>
          ⚠ {totalCondicionados}
          {' '}con condiciones
        </span>

      </div>

      {total === 0 && (
        <p className={styles.mensaje}>
          No hay usos registrados para esta zona.
        </p>
      )}

      {resultado.permitidos.length > 0 && (

        <div className={styles.tags}>

          {resultado.permitidos.map((uso) => (
            <span
              key={uso.key}
              className={`${styles.tag} ${
                uso.key === subrubroKey
                  ? styles.tagSeleccionado
                  : ''
              }`}
            >
              {uso.nombre}
            </span>
          ))}

        </div>
      )}

      {Array.from(
        resultado.condicionados.entries(),
      ).map(([condicion, actividades]) => (

        <div
          key={condicion}
          className={styles.grupoCondicion}
        >

          <div className={styles.condicionHeader}>
            <span>⚠</span>
            <span>{condicion}</span>
          </div>

          <div className={styles.tagsCondicion}>

            {actividades.map((uso) => (
              <span
                key={uso.key}
                className={`${styles.tagCondicion} ${
                  uso.key === subrubroKey
                    ? styles.tagSeleccionado
                    : ''
                }`}
              >
                {uso.nombre}
              </span>
            ))}

          </div>

        </div>
      ))}

    </section>
  );
}
