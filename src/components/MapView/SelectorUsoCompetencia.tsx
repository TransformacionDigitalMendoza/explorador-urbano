
import { useEffect, useState } from 'react';

import { useSeleccion } from '../../state/SeleccionContext';

import { useComercios } from '../../state/ComerciosContext';

import styles from './SelectorUsoCompetencia.module.css';

export function SelectorUsoCompetencia() {

  const { parcela, zonaNombre } = useSeleccion();

  const {
    usoCompetenciaKey,
    usoCompetenciaNombre,
    analisisCompetenciaActivo,
    usosDisponiblesCompetencia,
    seleccionarUsoCompetencia,
  } = useComercios();

  const [usoElegido, setUsoElegido] =
    useState('');

  const [mostrarSelector, setMostrarSelector] =
    useState(false);

  useEffect(() => {

    setUsoElegido(usoCompetenciaKey ?? '');

    setMostrarSelector(false);

  }, [parcela, usoCompetenciaKey]);

  if (!parcela) return null;

  const usoPendiente =
    usosDisponiblesCompetencia.find(
      (uso) => uso.key === usoElegido,
    );

  function analizarCompetencia() {

    if (!usoPendiente) return;

    seleccionarUsoCompetencia(usoPendiente.key);

    setMostrarSelector(false);

  }

  function quitarUso() {

    seleccionarUsoCompetencia(null);

    setUsoElegido('');

    setMostrarSelector(false);

  }

  // ======================================
  // ANÁLISIS ACTIVO
  // ======================================

  if (
    analisisCompetenciaActivo &&
    !mostrarSelector
  ) {

    return (

      <div className={styles.contenedor}>

        <div className={styles.tarjetaActiva}>

          <div className={styles.header}>

            <span className={styles.iconoActivo}>
              ✓
            </span>

            <div className={styles.info}>

              <small>
                Competencia directa activa
              </small>

              <strong>
                {usoCompetenciaNombre}
              </strong>

            </div>

          </div>

          <div className={styles.acciones}>

            <button
              type="button"
              className={styles.btnSecundario}
              onClick={() =>
                setMostrarSelector(true)
              }
            >
              Cambiar uso
            </button>

            <button
              type="button"
              className={styles.btnSecundario}
              onClick={quitarUso}
            >
              × Quitar uso
            </button>

          </div>

        </div>

      </div>

    );
  }

  // ======================================
  // SIN USO DE COMPARACIÓN
  // ======================================

  return (

    <div className={styles.contenedor}>

      <section
        className={styles.tarjeta}
        aria-label="Selección de uso para competencia"
      >

        <div className={styles.header}>

          <span className={styles.icono}>
            ⓘ
          </span>

          <div className={styles.info}>

            <strong>
              {analisisCompetenciaActivo
                ? 'Cambiar uso de comparación'
                : '¿Querés analizar la competencia directa?'}
            </strong>

            <small>
              Zona {zonaNombre ?? 'sin identificar'}
            </small>

          </div>

        </div>

        <p className={styles.descripcion}>

          {analisisCompetenciaActivo
            ? 'Seleccioná una actividad diferente para actualizar el análisis.'
            : 'No seleccionaste un uso permitido. Elegí una de las actividades habilitadas en esta zona para conocer su potencial competencia directa.'}

        </p>

        {usosDisponiblesCompetencia.length > 0 ? (

          <>

            <select
              className={styles.select}
              value={usoElegido}
              onChange={(event) =>
                setUsoElegido(event.target.value)
              }
              aria-label="Uso para analizar competencia"
            >

              <option value="">
                Seleccionar uso permitido...
              </option>

              {usosDisponiblesCompetencia.map(
                (uso) => (

                  <option
                    key={uso.key}
                    value={uso.key}
                  >
                    {uso.nombre}
                  </option>

                ),
              )}

            </select>

            {usoPendiente?.condicion &&
              !['SI', 'SÍ'].includes(
                usoPendiente.condicion
                  .trim()
                  .toUpperCase(),
              ) && (

                <p className={styles.condicion}>

                  ⚠ Uso sujeto a condiciones:
                  {' '}{usoPendiente.condicion}

                </p>

            )}

            <button
              type="button"
              className={styles.btnPrimario}
              onClick={analizarCompetencia}
              disabled={!usoPendiente}
            >
              Analizar competencia directa
            </button>

          </>

        ) : (

          <p className={styles.descripcion}>
            No hay usos disponibles para
            la zona seleccionada.
          </p>

        )}

        {analisisCompetenciaActivo && (

          <button
            type="button"
            className={styles.btnSecundario}
            onClick={() => {

              setUsoElegido(
                usoCompetenciaKey ?? '',
              );

              setMostrarSelector(false);

            }}
          >
            Cancelar
          </button>

        )}

        <p className={styles.nota}>

          La selección no modifica la parcela
          ni el radio de búsqueda.

        </p>

      </section>

    </div>

  );
}
