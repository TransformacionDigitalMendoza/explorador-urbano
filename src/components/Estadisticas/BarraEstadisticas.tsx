
import { useMemo, useState } from 'react';

import { useSeleccion } from '../../state/SeleccionContext';
import { useComercios } from '../../state/ComerciosContext';

import {
  contarActividades,
  formatearAntiguedad,
  type ActividadComercial,
} from '../../utils/comercios';

import styles from './BarraEstadisticas.module.css';

const COLORES = [
  '#F7921E',
  '#22c55e',
  '#3b82f6',
  '#8b5cf6',
  '#eab308',
  '#14b8a6',
  '#64748b',
  '#ec4899',
  '#84cc16',
  '#0ea5e9',
];

export function BarraEstadisticas() {
  const { parcela } = useSeleccion();

  const {
    comercios,
    estadisticas,
    estado,
    mostrarEnMapa,
    filtrosActivos,
    alternarFiltro,
    limpiarFiltros,
  } = useComercios();

  const [abierta, setAbierta] = useState(false);

  const actividades = useMemo(
    () => contarActividades(comercios),
    [comercios],
  );

  const competencia = useMemo(
    () => contarActividades(
      comercios.filter((c) => c.esCompetencia),
    ),
    [comercios],
  );

  const otros = useMemo(
    () => contarActividades(
      comercios.filter((c) => !c.esCompetencia),
    ),
    [comercios],
  );

  if (!parcela || !mostrarEnMapa) return null;

  return (
    <section
      className={styles.barra}
      aria-label="Estadísticas comerciales"
    >
      <button
        type="button"
        className={styles.toggle}
        onClick={() => setAbierta(!abierta)}
        aria-expanded={abierta}
      >
        <span>▥ Estadísticas del área</span>

        <span className={styles.resumen}>
          {estado === 'loading'
            ? 'Actualizando...'
            : estado === 'ready'
              ? `${estadisticas.total} comercios · ${estadisticas.competencia} competencia`
              : 'Sin datos'}
        </span>

        <span>{abierta ? '⌄' : '⌃'}</span>
      </button>

      {abierta && (
        <div className={styles.contenido}>

          {estado === 'loading' && (
            <p className={styles.mensaje}>
              Actualizando estadísticas...
            </p>
          )}

          {estado === 'error' && (
            <p className={styles.mensaje}>
              No se pudieron cargar las estadísticas.
            </p>
          )}

          {estado === 'ready' && (
            <>
              {/* INDICADORES */}

              <div className={styles.kpis}>
                <Kpi
                  titulo="Total comercios"
                  valor={estadisticas.total}
                />

                <Kpi
                  titulo="Competencia directa"
                  valor={estadisticas.competencia}
                  verde
                />

                <Kpi
                  titulo="Antigüedad promedio"
                  valor={formatearAntiguedad(
                    estadisticas.antiguedadPromedio,
                  )}
                />

                <Kpi
                  titulo="Antigüedad competencia"
                  valor={formatearAntiguedad(
                    estadisticas.antiguedadCompetencia,
                  )}
                />
              </div>

              {/* FILTROS ACTIVOS */}

              {filtrosActivos.size > 0 && (
                <div className={styles.filtroActivo}>
                  <span>
                    {filtrosActivos.size}
                    {' '}actividad(es) filtradas
                  </span>

                  <button
                    type="button"
                    onClick={limpiarFiltros}
                  >
                    × Limpiar filtros
                  </button>
                </div>
              )}

              {/* GRÁFICO */}

              <GraficoActividades
                actividades={actividades}
                filtrosActivos={filtrosActivos}
                onSeleccionar={alternarFiltro}
              />

              {/* RANKINGS */}

              <div className={styles.rankings}>
                <Ranking
                  titulo="Competencia directa"
                  actividades={competencia}
                  filtrosActivos={filtrosActivos}
                  onSeleccionar={alternarFiltro}
                  verde
                />

                <Ranking
                  titulo="Otros rubros en el área"
                  actividades={otros}
                  filtrosActivos={filtrosActivos}
                  onSeleccionar={alternarFiltro}
                />
              </div>
            </>
          )}

        </div>
      )}
    </section>
  );
}

// ======================================
// TARJETA KPI
// ======================================

function Kpi({
  titulo,
  valor,
  verde = false,
}: {
  titulo: string;
  valor: string | number;
  verde?: boolean;
}) {
  return (
    <div className={styles.kpi}>
      <small>{titulo}</small>

      <strong className={verde ? styles.verde : ''}>
        {valor}
      </strong>
    </div>
  );
}

// ======================================
// GRÁFICO DE ACTIVIDADES
// ======================================

function GraficoActividades({
  actividades,
  filtrosActivos,
  onSeleccionar,
}: {
  actividades: ActividadComercial[];
  filtrosActivos: Set<string>;
  onSeleccionar: (key: string) => void;
}) {
  const principales = actividades.slice(0, 10);

  const total = actividades.reduce(
    (suma, actividad) =>
      suma + actividad.cantidad,
    0,
  );

  if (!total) {
    return (
      <p className={styles.mensaje}>
        No hay actividades para representar.
      </p>
    );
  }

  const cantidadOtros = actividades
    .slice(10)
    .reduce(
      (suma, actividad) =>
        suma + actividad.cantidad,
      0,
    );

  const radio = 48;
  const circunferencia = 2 * Math.PI * radio;

  let acumulado = 0;

  const segmentos = principales.map(
    (actividad, index) => {
      const proporcion = actividad.cantidad / total;
      const longitud = proporcion * circunferencia;
      const desplazamiento = acumulado;

      acumulado += longitud;

      return {
        ...actividad,
        porcentaje: proporcion * 100,
        longitud,
        desplazamiento,
        color: COLORES[index],
      };
    },
  );

  return (
    <section className={styles.graficoSeccion}>
      <h3>Distribución de actividades comerciales</h3>

      <div className={styles.graficoLayout}>

        <svg
          viewBox="0 0 130 130"
          className={styles.grafico}
          role="img"
          aria-label="Distribución de actividades comerciales"
        >
          {/* BASE Y ACTIVIDADES RESTANTES */}

          <circle
            cx={65}
            cy={65}
            r={radio}
            fill="none"
            stroke="#cbd5e1"
            strokeWidth={24}
          />

          {segmentos.map((segmento) => (
            <circle
              key={segmento.key}
              cx={65}
              cy={65}
              r={radio}
              fill="none"
              stroke={segmento.color}
              strokeWidth={24}
              strokeDasharray={
                `${segmento.longitud} ${Math.max(
                  0,
                  circunferencia - segmento.longitud,
                )}`
              }
              strokeDashoffset={
                -segmento.desplazamiento
              }
              transform="rotate(-90 65 65)"
            />
          ))}

          <text
            x={65}
            y={64}
            textAnchor="middle"
            fontSize={20}
            fontWeight={700}
            fill="#0f172a"
          >
            {total}
          </text>

          <text
            x={65}
            y={77}
            textAnchor="middle"
            fontSize={8}
            fill="#64748b"
          >
            Actividades
          </text>

        </svg>

        <div className={styles.leyenda}>
          {segmentos.map((segmento) => (
            <button
              key={segmento.key}
              type="button"
              className={`${styles.leyendaItem} ${
                filtrosActivos.has(segmento.key)
                  ? styles.seleccionado
                  : ''
              }`}
              onClick={() =>
                onSeleccionar(segmento.key)
              }
              title={segmento.nombre}
              aria-pressed={
                filtrosActivos.has(segmento.key)
              }
            >
              <i
                style={{
                  background: segmento.color,
                }}
              />

              <span>{segmento.nombre}</span>

              <strong>
                {segmento.porcentaje.toFixed(1)}%
              </strong>
            </button>
          ))}

          {cantidadOtros > 0 && (
            <div className={styles.leyendaItem}>
              <i style={{ background: '#cbd5e1' }} />

              <span>Resto de actividades</span>

              <strong>
                {(cantidadOtros / total * 100).toFixed(1)}%
              </strong>
            </div>
          )}
        </div>

      </div>

      <p className={styles.aclaracion}>
        Un comercio puede registrar más de una
        actividad. Seleccioná un rubro para
        aplicar un filtro.
      </p>
    </section>
  );
}

// ======================================
// RANKING DE ACTIVIDADES
// ======================================

function Ranking({
  titulo,
  actividades,
  filtrosActivos,
  onSeleccionar,
  verde = false,
}: {
  titulo: string;
  actividades: ActividadComercial[];
  filtrosActivos: Set<string>;
  onSeleccionar: (key: string) => void;
  verde?: boolean;
}) {
  const maximo = Math.max(
    1,
    ...actividades.map((a) => a.cantidad),
  );

  return (
    <section className={styles.ranking}>

      <div className={styles.rankingHeader}>
        <h3 className={verde ? styles.verde : ''}>
          {titulo}
        </h3>

        <span>{actividades.length}</span>
      </div>

      {!actividades.length && (
        <p className={styles.mensaje}>
          No hay actividades registradas.
        </p>
      )}

      <div className={styles.rankingLista}>
        {actividades.map((actividad) => (
          <button
            type="button"
            key={actividad.key}
            className={`${styles.rankingItem} ${
              filtrosActivos.has(actividad.key)
                ? styles.seleccionado
                : ''
            }`}
            onClick={() =>
              onSeleccionar(actividad.key)
            }
            aria-pressed={
              filtrosActivos.has(actividad.key)
            }
          >
            <div className={styles.rankingFila}>
              <span>{actividad.nombre}</span>

              <strong>{actividad.cantidad}</strong>
            </div>

            <div className={styles.progreso}>
              <div
                style={{
                  width: `${
                    actividad.cantidad / maximo * 100
                  }%`,
                  background: verde
                    ? '#22c55e'
                    : '#f7921e',
                }}
              />
            </div>

            <small>
              Antigüedad: {
                formatearAntiguedad(
                  actividad.antiguedadPromedio,
                )
              }
            </small>
          </button>
        ))}
      </div>

    </section>
  );
}
