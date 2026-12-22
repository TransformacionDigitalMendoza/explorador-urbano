
import {
  useState,
} from 'react';

import {
  CAPAS_POI,
} from '../../config/capasPOI';

import {
  usePOI,
} from '../../state/POIContext';

import {
  useSeleccion,
} from '../../state/SeleccionContext';

import {
  obtenerNombrePOI,
  obtenerDireccionPOI,
} from '../../api/poi';

import styles from './POIPanel.module.css';

export function POIPanel() {

  const {
    parcela,
    bufferMeters,
    setBufferMeters,
  } = useSeleccion();

  const {
    capasActivas,
    datosCapas,
    grupos,
    total,
    cargando,

    alternarCapa,
    activarTodas,
    desactivarTodas,
    reintentarCapa,

    poiSeleccionado,
    seleccionarPOI,
  } = usePOI();

  const [expandidos, setExpandidos] =
    useState<Set<string>>(() => new Set());

  function alternarGrupo(id: string) {

    setExpandidos((actual) => {

      const siguiente = new Set(actual);

      if (siguiente.has(id)) {
        siguiente.delete(id);
      } else {
        siguiente.add(id);
      }

      return siguiente;
    });
  }

  return (
    <div className={styles.contenedor}>

      {/* RADIO DE BÚSQUEDA */}

      {parcela && (

        <section className={styles.tarjeta}>

          <div className={styles.headerRadio}>

            <strong>Radio de búsqueda</strong>

            <span>{bufferMeters} m</span>

          </div>

          <input
            type="range"
            min={50}
            max={600}
            step={25}
            value={bufferMeters}
            onChange={(event) => {

              setBufferMeters(
                Number(event.target.value),
              );

              setExpandidos(new Set());

            }}
            className={styles.slider}
            aria-label="Radio de búsqueda POI"
          />

          <div className={styles.sliderLabels}>

            <span>50 m</span>
            <span>200 m</span>
            <span>600 m</span>

          </div>

        </section>

      )}

      {/* CAPAS DISPONIBLES */}

      <section className={styles.tarjeta}>

        <div className={styles.tarjetaHeader}>

          <h3>Capas de puntos de interés</h3>

          <span className={styles.badge}>
            {capasActivas.size}/{CAPAS_POI.length}
          </span>

        </div>

        <p className={styles.descripcion}>
          Activá las capas que querés visualizar
          sobre el mapa.
        </p>

        <div className={styles.acciones}>

          <button
            type="button"
            onClick={activarTodas}
            disabled={
              capasActivas.size ===
              CAPAS_POI.length
            }
          >
            ✓ Activar todas
          </button>

          <button
            type="button"
            onClick={desactivarTodas}
            disabled={!capasActivas.size}
          >
            × Desactivar todas
          </button>

        </div>

        <div className={styles.capas}>

          {CAPAS_POI.map((capa) => {

            const activa =
              capasActivas.has(capa.id);

            const datos = datosCapas[capa.id];

            return (

              <div
                key={capa.id}
                className={styles.capaContenedor}
              >

                <label
                  className={`${styles.capa} ${
                    activa
                      ? styles.capaActiva
                      : ''
                  }`}
                >

                  <input
                    type="checkbox"
                    checked={activa}
                    onChange={() =>
                      alternarCapa(capa.id)
                    }
                  />

                  <span className={styles.icono}>
                    {capa.icono}
                  </span>

                  <span className={styles.nombre}>
                    {capa.nombre}
                  </span>

                  {activa &&
                    datos?.estado === 'loading' && (
                    <span
                      className={styles.miniSpinner}
                      aria-label="Cargando capa"
                    />
                  )}

                  <i
                    className={styles.puntoColor}
                    style={{
                      background: capa.color,
                    }}
                  />

                </label>

                {activa &&
                  datos?.estado === 'error' && (

                  <div className={styles.error}>

                    <span>
                      No se pudo cargar la capa.
                    </span>

                    <button
                      type="button"
                      title={datos.error ?? ''}
                      onClick={() =>
                        reintentarCapa(capa.id)
                      }
                    >
                      Reintentar
                    </button>

                  </div>

                )}

              </div>

            );

          })}

        </div>

      </section>

      {/* RESULTADOS DENTRO DEL BUFFER */}

      <section className={styles.tarjeta}>

        <div className={styles.tarjetaHeader}>

          <h3>Puntos de interés en el área</h3>

          <span className={styles.badge}>
            {total}
          </span>

        </div>

        {!capasActivas.size && (

          <div className={styles.placeholder}>

            <span>◎</span>

            <p>
              Activá una o más capas de
              puntos de interés.
            </p>

          </div>

        )}

        {capasActivas.size > 0 &&
          !parcela && (

          <div className={styles.placeholder}>

            <span>⌖</span>

            <p>
              Seleccioná una parcela para
              analizar los puntos de interés
              cercanos.
            </p>

          </div>

        )}

        {parcela && cargando && (

          <div
            className={styles.cargando}
            role="status"
          >

            <span className={styles.miniSpinner} />

            Cargando capas de información...

          </div>

        )}

        {parcela &&
          !cargando &&
          capasActivas.size > 0 &&
          total === 0 && (

          <div className={styles.placeholder}>

            <p>
              No se encontraron elementos en
              el área entre las capas cargadas.
            </p>

          </div>

        )}

        {parcela && grupos.map((grupo) => {

          if (!grupo.elementos.length) {
            return null;
          }

          const expandido =
            expandidos.has(grupo.capa.id);

          const visibles = expandido
            ? grupo.elementos
            : grupo.elementos.slice(0, 5);

          return (

            <div
              className={styles.grupo}
              key={grupo.capa.id}
            >

              <div className={styles.grupoHeader}>

                <span className={styles.icono}>
                  {grupo.capa.icono}
                </span>

                <strong>
                  {grupo.capa.nombre}
                </strong>

                <span
                  className={styles.grupoCantidad}
                  style={{
                    background:
                      `${grupo.capa.color}20`,
                    color: grupo.capa.color,
                  }}
                >
                  {grupo.elementos.length}
                </span>

              </div>

              {visibles.map((elemento) => {

                const seleccionado =
                  poiSeleccionado?.id ===
                  elemento.id;

                const direccion =
                  obtenerDireccionPOI(
                    elemento.feature,
                  );

                return (

                  <button
                    key={elemento.id}
                    type="button"
                    className={`${styles.elemento} ${
                      seleccionado
                        ? styles.elementoSeleccionado
                        : ''
                    }`}
                    onClick={() =>
                      seleccionarPOI(elemento)
                    }
                    aria-pressed={seleccionado}
                  >

                    <i
                      className={styles.puntoColor}
                      style={{
                        background:
                          grupo.capa.color,
                      }}
                    />

                    <span className={styles.elementoInfo}>

                      <strong>
                        {obtenerNombrePOI(
                          elemento.feature,
                        )}
                      </strong>

                      {direccion && (
                        <small>⌖ {direccion}</small>
                      )}

                    </span>

                    <span
                      style={{
                        color: grupo.capa.color,
                      }}
                    >
                      ⌖
                    </span>

                  </button>

                );

              })}

              {grupo.elementos.length > 5 && (

                <button
                  type="button"
                  className={styles.verMas}
                  onClick={() =>
                    alternarGrupo(grupo.capa.id)
                  }
                  style={{
                    color: grupo.capa.color,
                  }}
                >
                  {expandido
                    ? '− Ver menos'
                    : `+ Ver más (${grupo.elementos.length - 5})`}
                </button>

              )}

            </div>

          );

        })}

      </section>

    </div>
  );
}
