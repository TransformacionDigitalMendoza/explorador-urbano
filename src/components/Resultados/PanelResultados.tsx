
import { useEffect, useRef, useState } from 'react';

import { useSeleccion } from '../../state/SeleccionContext';
import { useComercios } from '../../state/ComerciosContext';
import { usePOI } from '../../state/POIContext';

import {
  calcularSuperficieParcela,
} from '../../utils/indicadores';

import { UsosPermitidos } from './UsosPermitidos';
import { IndicadoresUrbanos } from './IndicadoresUrbanos';
import { ComerciosPanel } from './ComerciosPanel';
import { POIPanel } from './POIPanel';

import styles from './Resultados.module.css';
import { useAlquileres } from '../../state/AlquileresContext';
import { AlquileresPanel } from './AlquileresPanel';

// ======================================
// TIPOS
// ======================================

type Pestana = 'usos' | 'comercios' | 'poi' | 'indicadores' | 'alquileres';

interface PanelResultadosProps {
  onResetear: () => void;
}

// ======================================
// COMPONENTE PRINCIPAL
// ======================================

export function PanelResultados({
  onResetear,
}: PanelResultadosProps) {

  // CONTEXTOS

  const {
    zonaNombre,
    parcela,
    parcelas,
    zonaParcelasCargada,
    cargandoParcelas,
    errorParcelas,
    solicitudIndicadores,
    solicitudComercios,
  } = useSeleccion();

  const {
    setMostrarEnMapa,
  } = useComercios();

  const {
    setPanelActivo,
  } = usePOI();

  const { solicitudAlquileres, limpiarAlquileres } = useAlquileres();

  // ESTADOS

  const [pestana, setPestana] =
    useState<Pestana>('usos');

  const [expandido, setExpandido] =
    useState(false);
  const contenidoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (contenidoRef.current) contenidoRef.current.scrollTop = 0;
  }, [pestana]);

  // ======================================
  // VISIBILIDAD DE COMERCIOS
  // ======================================

  useEffect(() => {

    setMostrarEnMapa(
      pestana === 'comercios' &&
      Boolean(parcela),
    );

    return () => {
      setMostrarEnMapa(false);
    };

  }, [
    pestana,
    parcela,
    setMostrarEnMapa,
  ]);

  // ======================================
  // VISIBILIDAD DE POI
  // ======================================

  useEffect(() => {

    setPanelActivo(
      pestana === 'poi',
    );

    return () => {
      setPanelActivo(false);
    };

  }, [
    pestana,
    setPanelActivo,
  ]);

  // ======================================
  // ABRIR RESULTADOS AL SELECCIONAR PARCELA
  // ======================================

  useEffect(() => {

    if (zonaNombre || parcela) {

      setPestana('usos');
      setExpandido(true);

    }

  }, [zonaNombre, parcela]);

  const ultimaSolicitud = useRef(solicitudIndicadores);

  useEffect(() => {
    if (ultimaSolicitud.current === solicitudIndicadores) return;
    ultimaSolicitud.current = solicitudIndicadores;
    if (parcela && zonaNombre) {
      setPestana('indicadores');
      setExpandido(true);
    }
  }, [solicitudIndicadores, parcela, zonaNombre]);

  const ultimaSolicitudComercios = useRef(solicitudComercios);

  useEffect(() => {
    if (ultimaSolicitudComercios.current === solicitudComercios) return;
    ultimaSolicitudComercios.current = solicitudComercios;
    if (parcela) {
      setPestana('comercios');
      setExpandido(true);
    }
  }, [solicitudComercios, parcela]);

  const ultimaSolicitudAlquileres = useRef(solicitudAlquileres);
  useEffect(() => {
    if (ultimaSolicitudAlquileres.current === solicitudAlquileres) return;
    ultimaSolicitudAlquileres.current = solicitudAlquileres;
    setPestana('alquileres');
    setExpandido(true);
  }, [solicitudAlquileres]);

  useEffect(() => {
    if (!parcela && (pestana === 'indicadores' || cargandoParcelas)) setPestana('usos');
  }, [parcela, pestana, cargandoParcelas]);

  // ======================================
  // INFORMACIÓN CATASTRAL
  // ======================================

  const props = parcela?.properties;

  const padron =
    props?.par_pad_mu ??
    props?.PAR_PAD_MU ??
    props?.par_nomenc ??
    props?.PAR_NOMENC ??
    props?.objectid ??
    props?.OBJECTID ??
    'Sin datos';

  const superficie =
    calcularSuperficieParcela(parcela);

  // ======================================
  // RESET GENERAL
  // ======================================

  function handleResetear() {

    limpiarAlquileres();
    onResetear();

    setPestana('usos');
    setExpandido(false);

    setMostrarEnMapa(false);
    setPanelActivo(false);

  }

  // ======================================
  // INTERFAZ
  // ======================================

  return (
    <aside
      className={`${styles.panel} ${
        expandido
          ? styles.panelExpandido
          : ''
      }`}
      aria-label="Resultados de búsqueda"
    >

      {/* CONTROL MOBILE */}

      <button
        type="button"
        className={styles.handleMobile}
        onClick={() => setExpandido(!expandido)}
        aria-expanded={expandido}
      >
        {expandido ? '⌄' : '⌃'} Resultados
      </button>

      {/* ENCABEZADO */}

      <div className={styles.accionesTop}>

        <strong>Resultados</strong>

        <button
          type="button"
          className={styles.btnReset}
          onClick={handleResetear}
        >
          ↺ Resetear
        </button>

      </div>

      {/* PESTAÑAS */}

      <nav
        className={styles.tabs}
        style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}
        aria-label="Tipo de resultado"
      >

        <button
          type="button"
          className={`${styles.tab} ${
            pestana === 'usos'
              ? styles.tabActivo
              : ''
          }`}
          onClick={() => setPestana('usos')}
          aria-pressed={pestana === 'usos'}
        >
          <span>▱</span>
          Usos
        </button>

        <button
          type="button"
          className={`${styles.tab} ${
            pestana === 'comercios'
              ? styles.tabActivo
              : ''
          }`}
          onClick={() => setPestana('comercios')}
          aria-pressed={pestana === 'comercios'}
        >
          <span>▦</span>
          Comercios
        </button>

        <button
          type="button"
          className={`${styles.tab} ${
            pestana === 'poi'
              ? styles.tabActivo
              : ''
          }`}
          onClick={() => setPestana('poi')}
          aria-pressed={pestana === 'poi'}
        >
          <span>◎</span>
          POI
        </button>

        <button
          type="button"
          className={`${styles.tab} ${pestana === 'indicadores' ? styles.tabActivo : ''}`}
          onClick={() => setPestana('indicadores')}
          aria-pressed={pestana === 'indicadores'}
          disabled={!parcela || !zonaNombre}
          style={{ minWidth: 0, paddingInline: 2, flex: '1 1 0', fontSize: 10 }}
        >
          <span>▥</span>
          Indicadores
        </button>

        <button type="button" className={`${styles.tab} ${pestana === 'alquileres' ? styles.tabActivo : ''}`} onClick={() => setPestana('alquileres')} aria-pressed={pestana === 'alquileres'} style={{minWidth:0,paddingInline:2,fontSize:10}}>
          <span>⌂</span>Alquileres
        </button>
      </nav>

      <div className={styles.contenido} ref={contenidoRef}>

        {/* ============================== */}
        {/* PESTAÑA USOS                  */}
        {/* ============================== */}

        {pestana === 'usos' && (
          <>

            {cargandoParcelas && (

              <div
                className={styles.placeholder}
                role="status"
              >

                <span className={styles.spinner} />

                <p>
                  Cargando información catastral...
                </p>

              </div>

            )}

            {errorParcelas && (

              <p
                className={styles.error}
                role="alert"
              >
                {errorParcelas}
              </p>

            )}

            {!zonaNombre &&
              !parcela &&
              !cargandoParcelas &&
              !errorParcelas && (

                <div className={styles.placeholder}>

                  <span
                    className={styles.placeholderIcono}
                  >
                    ⌖
                  </span>

                  <p>
                    Seleccioná una zona o parcela
                    en el mapa para ver sus usos
                    permitidos.
                  </p>

                </div>

            )}

            {zonaNombre && !cargandoParcelas && (
              <>

                {/* INFORMACIÓN CATASTRAL */}

                <section className={styles.tarjeta}>

                  <div className={styles.tarjetaHeader}>

                    <h3>
                      {parcela
                        ? 'Parcela seleccionada'
                        : 'Zona seleccionada'}
                    </h3>

                  </div>

                  {parcela && (

                    <div className={styles.padron}>

                      <small>Padrón municipal</small>

                      <strong>
                        {String(padron)}
                      </strong>

                    </div>

                  )}

                  <div className={styles.gridDos}>

                    <div className={styles.datoParcela}>

                      <small>Zona</small>

                      <strong>{zonaNombre}</strong>

                    </div>

                    {parcela && (

                      <div className={styles.datoParcela}>

                        <small>Superficie</small>

                        <strong>
                          {superficie !== null
                            ? `${superficie.toLocaleString('es-AR')} m²`
                            : 'Sin datos'}
                        </strong>

                      </div>

                    )}

                  </div>

                </section>

                {!parcela && zonaParcelasCargada === zonaNombre && parcelas.length > 0 && (
                  <p className={styles.mensaje}>
                    {parcelas.length.toLocaleString('es-AR')} parcelas disponibles en el mapa.
                    Seleccioná una para consultar sus datos.
                  </p>
                )}

                {/* USOS PERMITIDOS */}

                <UsosPermitidos />

              </>
            )}

          </>
        )}

        {/* ============================== */}
        {/* PESTAÑA COMERCIOS             */}
        {/* ============================== */}

        {pestana === 'indicadores' && parcela && zonaNombre && (
          <IndicadoresUrbanos key={zonaNombre} />
        )}

        {pestana === 'alquileres' && <AlquileresPanel />}

        {pestana === 'comercios' && (

          <ComerciosPanel />

        )}

        {/* ============================== */}
        {/* PESTAÑA POI                   */}
        {/* ============================== */}

        {pestana === 'poi' && (

          <POIPanel />

        )}

      </div>

    </aside>
  );
}
