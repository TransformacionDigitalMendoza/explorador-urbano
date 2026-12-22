
import {
  useEffect,
  useMemo,
  useState,
} from 'react';

import { fetchIndicadores } from '../../api/zonas';
import type { IndicadorUrbano } from '../../api/types';

import { useSeleccion } from '../../state/SeleccionContext';

import {
  calcularSuperficieParcela,
  seleccionarIndicador,
} from '../../utils/indicadores';

import { useVolumetria, type ModoVolumetria } from '../../state/VolumetriaContext';
import { crearVolumetria } from '../../utils/volumetriaUrbana';
import estilosVol from './VolumetriaPanel.module.css';
import styles from './Resultados.module.css';

type EstadoIndicadores =
  | { status: 'loading' }
  | {
      status: 'ready';
      data: IndicadorUrbano[];
    }
  | {
      status: 'error';
      message: string;
    };

function tieneValor(valor: unknown): boolean {
  return (
    valor !== null &&
    valor !== undefined &&
    valor !== ''
  );
}

function mostrarValor(valor: unknown): string {
  return tieneValor(valor)
    ? String(valor)
    : '—';
}

export function IndicadoresUrbanos() {
  const {
    zonaNombre,
    parcela,
    solicitudIndicadores,
  } = useSeleccion();
  const { setEscena } = useVolumetria();
  const [modo, setModo] = useState<ModoVolumetria>('volumen');
  const [visible, setVisible] = useState(true);

  const [recurso, setRecurso] =
    useState<EstadoIndicadores>({
      status: 'loading',
    });

  const superficie = useMemo(
    () => calcularSuperficieParcela(parcela),
    [parcela],
  );

  // Consultar indicadores al cambiar de zona.

  useEffect(() => {
    if (!zonaNombre) return;

    const controller = new AbortController();

    setRecurso({ status: 'loading' });

    fetchIndicadores(zonaNombre, {
      signal: controller.signal,
    }).then(

      (data) => {
        if (controller.signal.aborted) return;

        setRecurso({
          status: 'ready',
          data,
        });
      },

      (error: unknown) => {
        if (controller.signal.aborted) return;

        setRecurso({
          status: 'error',
          message:
            error instanceof Error
              ? error.message
              : 'Error al cargar indicadores.',
        });
      },

    );

    return () => controller.abort();

  }, [zonaNombre]);

  const indicador =
    recurso.status === 'ready'
      ? seleccionarIndicador(
          recurso.data,
          superficie,
        )
      : null;

  // El botón i vuelve a activar la volumetría si se había ocultado.
  useEffect(() => {
    setVisible(true);
    setModo('volumen');
  }, [solicitudIndicadores]);

  const modelo = useMemo(
    () => parcela && indicador ? crearVolumetria(parcela, indicador) : null,
    [parcela, indicador],
  );

  useEffect(() => {
    if (!visible || !parcela || !modelo) {
      setEscena(null);
      return;
    }
    const escena = { parcela, modelo, modo, solicitud: solicitudIndicadores };
    setEscena(escena);
    // Limpiar al cambiar de pestaña; no borrar una escena más reciente.
    return () => setEscena(actual => actual === escena ? null : actual);
  }, [visible, parcela, modelo, modo, solicitudIndicadores, setEscena]);

  if (!zonaNombre || !parcela) return null;
  const fmt = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 });

  return (
    <section className={styles.indicadores}>

      <header
        className={styles.indicadoresHeader}
        style={{ cursor: 'default' }}
      >

        <span className={styles.iconoIndicador}>
          ▥
        </span>

        <span className={styles.indicadoresTitulo}>

          <strong>Indicadores Urbanos</strong>

          <small>
            {zonaNombre} · {
              superficie !== null
                ? `${superficie.toLocaleString('es-AR')} m²`
                : 'Superficie sin datos'
            }
          </small>

        </span>

      </header>

      <div className={styles.indicadoresContenido}>

        {recurso.status === 'loading' && (
          <p className={styles.mensaje}>
            Cargando indicadores...
          </p>
        )}

        {recurso.status === 'error' && (
          <p className={styles.error} role="alert">
            {recurso.message}
          </p>
        )}

        {recurso.status === 'ready' &&
          !indicador && (
            <p className={styles.aviso}>
              No se encontraron indicadores
              aplicables a la superficie de
              esta parcela.
            </p>
        )}

        {indicador && (
          <>

            {/* El modelo reutiliza exactamente el indicador que se muestra debajo. */}
            {modelo ? (
              <section className={estilosVol.tarjeta} aria-label="Volumetría urbana">
                <div className={estilosVol.encabezado}>
                  <strong>Volumetría de la parcela</strong>
                  <button type="button" aria-pressed={visible} onClick={() => setVisible(v => !v)}>
                    {visible ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
                {visible && (
                  <>
                    <div className={estilosVol.modos} role="group" aria-label="Vista de indicadores">
                      <button type="button" aria-pressed={modo === 'volumen'} onClick={() => setModo('volumen')}>Volumen 3D</button>
                      <button type="button" aria-pressed={modo === 'planta'} onClick={() => setModo('planta')}>Planta FOS</button>
                    </div>
                    <div className={estilosVol.leyenda}>
                      <span><i className={estilosVol.lote} /> Límite real de parcela</span>
                      {modo === 'volumen' && modelo.datos.features.some(p => p.properties.tipo === 'basamento') && (
                        <span><i className={estilosVol.base} /> Basamento · {fmt(modelo.basamento ?? 0)} m</span>
                      )}
                      {modo === 'volumen' && modelo.datos.features.some(p => p.properties.tipo === 'altura') && (
                        <span><i className={modelo.alturaSinRetiros ? estilosVol.referencia : estilosVol.altura} /> {modelo.alturaSinRetiros ? 'Altura de referencia (sin retiros)' : 'Volumen superior'} · {fmt(modelo.altura ?? 0)} m</span>
                      )}
                      {modelo.areaMax !== null && <span><i className={estilosVol.maximo} /> FOS máx. ≈ {fmt(modelo.areaMax)} m²</span>}
                      {modelo.areaMin !== null && <span><i className={estilosVol.minimo} /> FOS mín. ≈ {fmt(modelo.areaMin)} m²</span>}
                      {modo === 'volumen' && modelo.retiroUniforme !== null && modelo.tieneHuellaRetiro && modelo.retiroUniforme > 0 && (
                        <span><i className={estilosVol.retiros} /> Retiro uniforme de referencia · {fmt(modelo.retiroUniforme)} m</span>
                      )}
                      {modo === 'planta' && modelo.retiros.filter(r => r.nombre !== 'Entre torres' && r.dibujado && r.aplicado !== null).map(r => (
                        <span key={r.nombre}>
                          <i className={r.nombre === 'Frontal' ? estilosVol.retiros : r.nombre === 'Lateral' ? estilosVol.lateral : estilosVol.posterior} />
                          {r.nombre} · {fmt(r.aplicado ?? 0)} m (contorno de referencia)
                        </span>
                      ))}
                    </div>
                  </>
                )}
                {modelo.retiros.length > 0 && (
                  <div className={estilosVol.cotas}>
                    <strong>Retiros de referencia</strong>
                    {modelo.retiros.map(r => (
                      <div key={r.nombre}>
                        <span>{r.nombre}</span>
                        <b>{r.original}{r.porcentaje && r.metros !== null ? ' ≈ ' + fmt(r.metros) + ' m' : ''}</b>
                      </div>
                    ))}
                    <small>Los porcentajes se estiman a la altura máxima. En planta, cada retiro dibuja una distancia a todo el perímetro, no un frente real; los contornos pueden coincidir. La separación se informa, no se dibujan varias torres.</small>
                  </div>
                )}
                <p className={estilosVol.nota}>
                  Simulación orientativa, no proyecto aprobado. FOS calculado sobre la geometría de {fmt(modelo.superficie)} m².
                  Sin orientación catastral verificada, se usa el mayor retiro perimetral en todos los lados (incluidos los mínimos de 3 m lateral y 6 m posterior, cuando hay dato).
                  Los parámetros de esquina y observaciones no se aplican automáticamente.
                </p>
                {modelo.avisos.map(aviso => <p key={aviso} className={estilosVol.aviso}>{aviso}</p>)}
              </section>
            ) : (
              <p className={styles.aviso}>No se pudo construir la geometría de referencia de esta parcela.</p>
            )}

            {/* FOS */}

            <div className={styles.bloqueIndicador}>

              <h4>
                FOS — Factor de ocupación del suelo
              </h4>

              <div className={styles.gridDos}>

                <DatoIndicador
                  etiqueta="Mínimo"
                  valor={indicador.fos_min}
                />

                <DatoIndicador
                  etiqueta="Máximo"
                  valor={indicador.fos_max}
                />

              </div>

            </div>

            {/* ALTURA MÁXIMA */}

            {tieneValor(indicador.altura_max) && (
              <div className={styles.bloqueIndicador}>

                <DatoIndicador
                  etiqueta="Altura máxima permitida"
                  valor={indicador.altura_max}
                />

              </div>
            )}

            {/* RETIROS */}

            <GrupoIndicadores
              titulo="Retiros y separaciones"
              campos={[
                {
                  etiqueta: 'Retiro frontal torre',
                  valor: indicador.retiro_frontal_torre,
                },
                {
                  etiqueta: 'Retiro lateral mínimo',
                  valor: indicador.retiro_lateral_min_3m,
                },
                {
                  etiqueta: 'Retiro posterior mínimo',
                  valor: indicador.retiro_posterior_min_6m,
                },
                {
                  etiqueta: 'Separación entre torres',
                  valor:
                    indicador.separacion_entre_torres_min_4m,
                },
              ]}
            />

            {/* PARÁMETROS DE PARCELA */}

            <GrupoIndicadores
              titulo="Parámetros de la parcela"
              campos={[
                {
                  etiqueta: 'Superficie mínima',
                  valor: indicador.sup_minima,
                },
                {
                  etiqueta: 'Basamento',
                  valor: indicador.basamento,
                },
                {
                  etiqueta: 'Frente mínimo de lote',
                  valor: indicador.frente_lote,
                },
                {
                  etiqueta: 'Rango de superficie',
                  valor: indicador.superficie,
                },
              ]}
            />

            {/* INDICADORES DE ESQUINA */}

            <GrupoIndicadores
              titulo="Indicadores para parcela de esquina"
              campos={[
                {
                  etiqueta: 'FIS esquina',
                  valor: indicador.fis_esquina,
                },
                {
                  etiqueta: 'FOS esquina',
                  valor: indicador.fos_esquina,
                },
                {
                  etiqueta: 'FOS esquina 1',
                  valor: indicador.fos_esquina_1,
                },
                {
                  etiqueta: 'FOS esquina 2',
                  valor: indicador.fos_esquina_2,
                },
              ]}
            />

            {/* OBSERVACIONES */}

            {tieneValor(indicador.observaciones) && (
              <div className={styles.aviso}>
                <strong>Observaciones</strong>

                <p>
                  {indicador.observaciones}
                </p>
              </div>
            )}

          </>
        )}

      </div>

    </section>
  );
}

function DatoIndicador({
  etiqueta,
  valor,
}: {
  etiqueta: string;
  valor: unknown;
}) {
  return (
    <div className={styles.datoIndicador}>
      <small>{etiqueta}</small>
      <strong>{mostrarValor(valor)}</strong>
    </div>
  );
}

function GrupoIndicadores({
  titulo,
  campos,
}: {
  titulo: string;
  campos: {
    etiqueta: string;
    valor: unknown;
  }[];
}) {

  const disponibles = campos.filter(
    (campo) => tieneValor(campo.valor),
  );

  if (!disponibles.length) return null;

  return (
    <div className={styles.bloqueIndicador}>

      <h4>{titulo}</h4>

      <div className={styles.gridDos}>

        {disponibles.map((campo) => (
          <DatoIndicador
            key={campo.etiqueta}
            etiqueta={campo.etiqueta}
            valor={campo.valor}
          />
        ))}

      </div>

    </div>
  );
}
