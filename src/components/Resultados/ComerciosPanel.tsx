
import { useMemo } from 'react';

import { useSeleccion } from '../../state/SeleccionContext';
import { useComercios } from '../../state/ComerciosContext';

import {
  formatearAntiguedad,
  type Comercio,
} from '../../utils/comercios';

import { FiltrosComercios } from './FiltrosComercios';

import styles from './Comercios.module.css';

// ======================================
// COMPONENTE PRINCIPAL
// ======================================

export function ComerciosPanel() {

  const {
    parcela,
    bufferMeters,
    setBufferMeters,
  } = useSeleccion();

  const {
    comercios,
    estadisticas,
    estado,
    error,
    refrescar,
comercioEnfocado,
enfocarComercio,

    // NUEVA LÓGICA DE COMPETENCIA

    analisisCompetenciaActivo,
    usoCompetenciaNombre,

  } = useComercios();

  // ======================================
  // AGRUPACIÓN DE COMERCIOS
  // ======================================

  const competencia = useMemo(() => {

    if (!analisisCompetenciaActivo) {
      return [];
    }

    return comercios.filter(
      (comercio) => comercio.esCompetencia,
    );

  }, [comercios, analisisCompetenciaActivo]);

  const otros = useMemo(() => {

    if (!analisisCompetenciaActivo) {
      return comercios;
    }

    return comercios.filter(
      (comercio) => !comercio.esCompetencia,
    );

  }, [comercios, analisisCompetenciaActivo]);

  // ======================================
  // SIN PARCELA SELECCIONADA
  // ======================================

  if (!parcela) {

    return (

      <div className={styles.placeholder}>

        <span className={styles.placeholderIcono}>
          ◎
        </span>

        <p>
          Seleccioná una parcela en el mapa
          para analizar los comercios del área.
        </p>

      </div>

    );

  }

  // ======================================
  // INTERFAZ PRINCIPAL
  // ======================================

  return (

    <div className={styles.contenedor}>

      {/* ============================== */}
      {/* RADIO DE BÚSQUEDA              */}
      {/* ============================== */}

      <section className={styles.tarjeta}>

        <div className={styles.radioHeader}>

          <strong>
            Radio de búsqueda
          </strong>

          <span className={styles.radioValor}>
            {bufferMeters} m
          </span>

        </div>

        <input
          type="range"
          min={50}
          max={600}
          step={25}
          value={bufferMeters}
          onChange={(event) =>
            setBufferMeters(
              Number(event.target.value),
            )
          }
          className={styles.slider}
          aria-label="Radio de búsqueda comercial"
        />

        <div className={styles.sliderLabels}>

          <span>50 m</span>

          <span>200 m</span>

          <span>600 m</span>

        </div>

        <button
          type="button"
          className={styles.btnRefrescar}
          onClick={() => refrescar()}
          disabled={estado === 'loading'}
        >

          {estado === 'loading'
            ? 'Actualizando...'
            : '↻ Actualizar comercios'}

        </button>

      </section>

      {/* ============================== */}
      {/* ESTADO DEL ANÁLISIS            */}
      {/* ============================== */}

      <section
        className={styles.tarjeta}
        style={{
          borderLeft: analisisCompetenciaActivo
            ? '3px solid #16a34a'
            : '3px solid #f7921e',

          background: analisisCompetenciaActivo
            ? '#f0fdf4'
            : '#fffaf5',
        }}
      >

        {analisisCompetenciaActivo ? (

          <>

            <strong
              style={{
                color: '#15803d',
                fontSize: '12px',
              }}
            >
              ✓ Análisis de competencia activo
            </strong>

            <p
              className={styles.nota}
              style={{
                marginTop: '8px',
              }}
            >

              <strong>Uso analizado:</strong>

              {' '}{usoCompetenciaNombre}

            </p>

            <p className={styles.nota}>

              Se identifican los comercios cuya
              actividad corresponde al uso
              seleccionado.

            </p>

          </>

        ) : (

          <>

            <strong
              style={{
                color: '#92400e',
                fontSize: '12px',
              }}
            >
              ⓘ Sin uso de comparación
            </strong>

            <p
              className={styles.nota}
              style={{
                marginTop: '8px',
              }}
            >

              No seleccionaste un uso permitido.
              Se muestran todos los comercios
              del área sin evaluar competencia
              directa.

            </p>

            <p className={styles.nota}>

              Seleccioná una actividad desde
              el mapa para conocer su potencial
              competencia directa.

            </p>

          </>

        )}

      </section>

      {/* ============================== */}
      {/* ESTADO DE CARGA                */}
      {/* ============================== */}

      {estado === 'loading' && (

        <div
          className={styles.placeholder}
          role="status"
        >

          <span className={styles.spinner} />

          <p>
            Consultando comercios del área...
          </p>

        </div>

      )}

      {/* ============================== */}
      {/* ERROR                          */}
      {/* ============================== */}

      {estado === 'error' && (

        <section className={styles.tarjeta}>

          <p
            className={styles.error}
            role="alert"
          >

            {error ||
              'No se pudieron cargar los comercios.'}

          </p>

          <button
            type="button"
            className={styles.btnRefrescar}
            onClick={() => refrescar()}
          >
            ↻ Reintentar
          </button>

        </section>

      )}

      {/* ============================== */}
      {/* RESULTADOS                     */}
      {/* ============================== */}

      {estado === 'ready' && (

        <>

          {/* INDICADORES */}

          <section className={styles.tarjeta}>

            <h3 className={styles.titulo}>
              Indicadores comerciales
            </h3>

            <div className={styles.kpis}>

              <Kpi
                titulo="Total comercios"
                valor={estadisticas.total}
              />

              <Kpi
                titulo="Competencia directa"
                valor={
                  analisisCompetenciaActivo
                    ? estadisticas.competencia
                    : 'N/D'
                }
                verde={analisisCompetenciaActivo}
              />

              <Kpi
                titulo="Antigüedad promedio"
                valor={formatearAntiguedad(
                  estadisticas.antiguedadPromedio,
                )}
                compacto
              />

              <Kpi
                titulo="Antigüedad competencia"
                valor={
                  analisisCompetenciaActivo
                    ? formatearAntiguedad(
                        estadisticas.antiguedadCompetencia,
                      )
                    : 'N/D'
                }
                compacto
                verde={analisisCompetenciaActivo}
              />

            </div>

          </section>

          {/* ============================== */}
          {/* FILTROS COMERCIALES             */}
          {/* ============================== */}

          <FiltrosComercios />

          {/* ============================== */}
          {/* LEYENDA                         */}
          {/* ============================== */}

          <section className={styles.leyenda}>

            {analisisCompetenciaActivo && (

              <div>

                <i className={styles.puntoVerde} />

                Competencia directa

              </div>

            )}

            <div>

              <i className={styles.puntoNaranja} />

              {analisisCompetenciaActivo
                ? 'Otros comercios'
                : 'Comercios relevados'}

            </div>

            <div>

              <i className={styles.puntoAzul} />

              Comercios agrupados

            </div>

            {analisisCompetenciaActivo && (

              <div>

                <i className={styles.puntoMixto} />

                Grupo con competencia

              </div>

            )}

          </section>

          {/* ============================== */}
          {/* LISTADO DE COMERCIOS            */}
          {/* ============================== */}

          <section className={styles.tarjeta}>

            <h3 className={styles.titulo}>
              Comercios en el área
            </h3>

            {comercios.length === 0 && (

              <div className={styles.placeholder}>

                <p>
                  No se encontraron comercios
                  para el radio y los filtros
                  seleccionados.
                </p>

              </div>

            )}

            {/* COMPETENCIA DIRECTA */}

            {analisisCompetenciaActivo && (

              <>

                <div
                  className={styles.grupoCompetencia}
                >

                  Competencia directa

                  <span>
                    {competencia.length}
                  </span>

                </div>

                {competencia.length === 0 && (

                  <p className={styles.nota}>

                    No se identificaron comercios
                    que coincidan con el uso
                    seleccionado.

                  </p>

                )}

                {competencia.map((comercio) => (

                  <ComercioCard
                    key={comercio.id}
                    comercio={comercio}
                    competenciaActiva={
                      analisisCompetenciaActivo
                    }
                    seleccionado={
                      comercioEnfocado?.id ===
                      comercio.id
                    }
onClick={() =>
  enfocarComercio(comercio)
}
                  />

                ))}

              </>

            )}

            {/* OTROS COMERCIOS O LISTADO GENERAL */}

            {otros.length > 0 && (

              <>

                <div className={styles.grupoOtros}>

                  {analisisCompetenciaActivo
                    ? 'Otros comercios'
                    : 'Comercios relevados'}

                  <span>
                    {otros.length}
                  </span>

                </div>

                {otros.map((comercio) => (

                  <ComercioCard
                    key={comercio.id}
                    comercio={comercio}
                    competenciaActiva={
                      analisisCompetenciaActivo
                    }
                    seleccionado={
                      comercioEnfocado?.id ===
                      comercio.id
                    }
onClick={() =>
  enfocarComercio(comercio)
}
                  />

                ))}

              </>

            )}

          </section>

        </>

      )}

    </div>

  );

}

// ======================================
// COMPONENTE KPI
// ======================================

interface KpiProps {

  titulo: string;

  valor: string | number;

  verde?: boolean;

  compacto?: boolean;

}

function Kpi({

  titulo,

  valor,

  verde = false,

  compacto = false,

}: KpiProps) {

  return (

    <div className={styles.kpi}>

      <small>
        {titulo}
      </small>

      <strong
        className={`
          ${verde ? styles.verde : ''}
          ${compacto ? styles.compacto : ''}
        `}
        style={
          valor === 'N/D'
            ? { color: '#94a3b8' }
            : undefined
        }
      >

        {valor}

      </strong>

    </div>

  );

}

// ======================================
// TARJETA DE COMERCIO
// ======================================

interface ComercioCardProps {

  comercio: Comercio;

  competenciaActiva: boolean;

  seleccionado: boolean;

  onClick: () => void;

}

function ComercioCard({

  comercio,

  competenciaActiva,

  seleccionado,

  onClick,

}: ComercioCardProps) {

  const esCompetencia =
    competenciaActiva &&
    comercio.esCompetencia;

  const direccion = [
    comercio.calle,
    comercio.numero,
  ]
    .filter(Boolean)
    .join(' ');

  const color = esCompetencia
    ? '#22c55e'
    : '#f7921e';

  return (

    <button
      type="button"
      className={styles.comercioCard}
      onClick={onClick}
      aria-pressed={seleccionado}
      style={{
        borderLeft: `3px solid ${color}`,

        background: seleccionado
          ? '#fff7ed'
          : undefined,
      }}
    >

      <div className={styles.comercioHeader}>

        <strong className={styles.comercioNombre}>

          {comercio.nombre ||
            'Comercio sin nombre'}

        </strong>

        {esCompetencia && (

          <span
            style={{
              color: '#15803d',
              background: '#dcfce7',
              padding: '3px 7px',
              borderRadius: '10px',
              fontSize: '9px',
              fontWeight: 600,
            }}
          >

            Competencia directa

          </span>

        )}

      </div>

      {direccion && (

        <div className={styles.comercioDireccion}>

          ⌖ {direccion}

        </div>

      )}

      {comercio.actividades.length > 0 && (

        <div className={styles.actividades}>

          {comercio.actividades.map(
            (actividad, index) => (

              <span
                key={`${actividad}-${index}`}
                className={styles.actividad}
              >

                {actividad}

              </span>

            ),
          )}

        </div>

      )}

      <div className={styles.comercioFooter}>

        <span className={styles.antiguedad}>

          Antigüedad: {
            formatearAntiguedad(
              comercio.conteoDias,
            )
          }

        </span>

        <span
          style={{
            color,
            fontSize: '15px',
          }}
        >

          ⌖

        </span>

      </div>

    </button>

  );

}
