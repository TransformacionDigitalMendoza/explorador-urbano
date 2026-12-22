

import {
  useState,
  useMemo,
  useEffect,
  useRef,
  type FormEvent,
} from 'react';

import {
  useCatalogo,
} from '../../state/CatalogoContext';

import {
  useSeleccion,
} from '../../state/SeleccionContext';

import {
  usePOI,
} from '../../state/POIContext';

import {
  normalizarTexto,
} from '../../utils/text';



import { useComercios } from '../../state/ComerciosContext';
import styles from './Buscadores.module.css';
import { SelectorAlquileres } from './SelectorAlquileres';
import { useAlquileres } from '../../state/AlquileresContext';

// ======================================
// COMPONENTE PRINCIPAL
// ======================================

export function Buscadores() {

  // ======================================
  // CONTEXTOS
  // ======================================

  const {
    usos,
  } = useCatalogo();

  const {
    subrubroKey,
    parcela,
    zonaNombre,
    cargandoParcelas,
    abrirComercios,
    seleccionarSubrubro,
    buscarPorPadron,
    resetear,
  } = useSeleccion();

  const {
    desactivarTodas,
  } = usePOI();

  const {
    usoCompetenciaKey,
    analisisCompetenciaActivo,
    usosDisponiblesCompetencia,
    seleccionarUsoCompetencia,
  } = useComercios();

  const { limpiarAlquileres } = useAlquileres();

  const claveActiva = parcela ? usoCompetenciaKey : subrubroKey;
  const sugerirCompetencia = Boolean(
    parcela && !analisisCompetenciaActivo && usos.status === 'ready'
    && usosDisponiblesCompetencia.length
  );
  const sinUsosParcela = Boolean(
    parcela && usos.status === 'ready' && !usosDisponiblesCompetencia.length
  );
  const selectorDisponible = usos.status === 'ready' && !cargandoParcelas;

  // ======================================
  // ESTADOS
  // ======================================

  const [direccion, setDireccion] =
    useState('');

  const [padron, setPadron] =
    useState('');

  const [busquedaUso, setBusquedaUso] =
    useState('');

  const [dropdownAbierto, setDropdownAbierto] =
    useState(false);

const buscandoDireccion = false;

  const [buscandoPadron, setBuscandoPadron] =
    useState(false);

  const [errorDireccion, setErrorDireccion] =
    useState<string | null>(null);

  const [errorPadron, setErrorPadron] =
    useState<string | null>(null);

  // ======================================
  // REFERENCIAS
  // ======================================

  const dropdownRef =
    useRef<HTMLDivElement>(null);

  const inputUsoRef =
    useRef<HTMLInputElement>(null);

  // ======================================
  // CATÁLOGO DE USOS
  // ======================================

  const actividades = useMemo(() => {

    if (usos.status !== 'ready') {
      return [];
    }

    const permitidos = new Set(
      usosDisponiblesCompetencia.map((actividad) => actividad.key),
    );

    return usos.data.subrubros
      .filter((actividad) => !parcela || permitidos.has(actividad.key))
      .map(
      (actividad) => ({

        key: actividad.key,

        nombre: actividad.subrubro,

        tema: actividad.tema,

        rubro: actividad.rubro,

        cantidadZonas:
          usos.data.subrubroAZonas.get(
            actividad.key,
          )?.size ?? 0,

      }),
    );

  }, [usos, parcela, usosDisponiblesCompetencia]);

  // ======================================
  // FILTRAR USOS PERMITIDOS
  // ======================================

  const actividadesFiltradas = useMemo(() => {

    const consulta =
      normalizarTexto(busquedaUso);

    if (!consulta) {
      return actividades;
    }

    return actividades.filter(
      (actividad) => {

        const texto = normalizarTexto(
          `${actividad.nombre} ` +
          `${actividad.tema} ` +
          `${actividad.rubro}`,
        );

        return consulta
          .split(' ')
          .every((palabra) =>
            texto.includes(palabra),
          );

      },
    );

  }, [actividades, busquedaUso]);

  // ======================================
  // USO ACTUALMENTE SELECCIONADO
  // ======================================

  const usoSeleccionado = useMemo(() => {

    return actividades.find(
      (actividad) =>
        actividad.key === claveActiva,
    ) ?? null;

  }, [actividades, claveActiva]);

  // Una parcela nueva siempre comienza con el selector cerrado.
  // Se limpia únicamente el texto de búsqueda, no el uso activo.
  useEffect(() => {
    setBusquedaUso('');
    setDropdownAbierto(false);
  }, [parcela, zonaNombre, subrubroKey, usoCompetenciaKey]);

  // ======================================
  // CERRAR DROPDOWN AL HACER CLIC FUERA
  // ======================================

  useEffect(() => {

    function handleClickFuera(
      event: PointerEvent,
    ) {

      const objetivo = event.target;

      if (
        objetivo instanceof Node &&
        dropdownRef.current &&
        !dropdownRef.current.contains(
          objetivo,
        )
      ) {

        setDropdownAbierto(false);

      }

    }

    function handleEscape(
      event: KeyboardEvent,
    ) {

      if (event.key === 'Escape') {

        setDropdownAbierto(false);

      }

    }

    document.addEventListener(
      'pointerdown',
      handleClickFuera,
    );

    document.addEventListener(
      'keydown',
      handleEscape,
    );

    return () => {

      document.removeEventListener(
        'pointerdown',
        handleClickFuera,
      );

      document.removeEventListener(
        'keydown',
        handleEscape,
      );

    };

  }, []);

  // ======================================
  // BUSCAR DIRECCIÓN
  // ======================================

async function handleBuscarDireccion(
  event: FormEvent<HTMLFormElement>,
) {

  event.preventDefault();

  if (!direccion.trim()) return;

  setDropdownAbierto(false);

  setErrorDireccion(
    'La búsqueda por dirección se encuentra temporalmente en mantenimiento.',
  );

}

  // ======================================
  // BUSCAR PADRÓN MUNICIPAL
  // ======================================

  async function handleBuscarPadron(
    event: FormEvent<HTMLFormElement>,
  ) {

    event.preventDefault();

    const consulta = padron.trim();

    if (!consulta || buscandoPadron) {
      return;
    }

    setBuscandoPadron(true);
    setErrorPadron(null);
    setDropdownAbierto(false);

    try {

      await buscarPorPadron(consulta);

    } catch (err) {

      console.error(
        'Error buscando padrón:',
        err,
      );

      setErrorPadron(
        'No se pudo encontrar el padrón.',
      );

    } finally {

      setBuscandoPadron(false);

    }

  }

  // ======================================
  // SELECCIONAR USO PERMITIDO
  // ======================================

  function handleSeleccionarUso(key: string) {
    if (!selectorDisponible || !actividades.some((a) => a.key === key)) return;
    setBusquedaUso('');
    setDropdownAbierto(false);

    if (parcela) {
      // Reutilizar la parcela y el buffer: NO llamar seleccionarSubrubro.
      seleccionarUsoCompetencia(key);
      abrirComercios();
    } else {
      seleccionarSubrubro(key);
    }
  }

  function abrirDropdown() {
    if (!selectorDisponible || dropdownAbierto) return;
    setBusquedaUso('');
    setDropdownAbierto(true);
  }

  function handleToggleDropdown() {
    if (dropdownAbierto) {
      setDropdownAbierto(false);
    } else {
      abrirDropdown();
      inputUsoRef.current?.focus();
    }
  }

  function quitarUso() {
    setBusquedaUso('');
    setDropdownAbierto(false);
    if (parcela) {
      seleccionarUsoCompetencia(null);
    } else {
      seleccionarSubrubro(null);
    }
  }

  // ======================================
  // LIMPIAR BÚSQUEDAS
  // ======================================

  function handleLimpiar() {

    setDireccion('');
    setPadron('');
    setBusquedaUso('');

    setErrorDireccion(null);
    setErrorPadron(null);

    setDropdownAbierto(false);

    limpiarAlquileres();
    resetear();

    desactivarTodas();

  }

  // ======================================
  // INTERFAZ
  // ======================================

  return (

    <div className={styles.barraHorizontal}>

      {/* ============================== */}
      {/* BUSCADOR DE DIRECCIÓN         */}
      {/* ============================== */}

      <form
        className={styles.campo}
        onSubmit={handleBuscarDireccion}
        style={{ position: 'relative' }}
      >

        <label htmlFor="buscar-direccion">

          Dirección

        </label>

        <div className={styles.inputConBoton}>

          <input
            id="buscar-direccion"
            type="text"
            placeholder="Ej. Colón 650"
            value={direccion}
            autoComplete="off"
            onChange={(event) => {

              setDireccion(
                event.target.value,
              );

              setErrorDireccion(null);

            }}
          />

          <button
            type="submit"
            className={styles.btnBuscar}
            disabled={
              !direccion.trim() ||
              buscandoDireccion
            }
            title="Buscar dirección"
            aria-label="Buscar dirección"
          >

            {buscandoDireccion
              ? '...'
              : <IconoBuscar />}

          </button>

        </div>

        {errorDireccion && (

          <MensajeError
            mensaje={errorDireccion}
          />

        )}

      </form>

      {/* ============================== */}
      {/* BUSCADOR DE PADRÓN            */}
      {/* ============================== */}

      <form
        className={styles.campo}
        onSubmit={handleBuscarPadron}
        style={{ position: 'relative' }}
      >

        <label htmlFor="buscar-padron">

          Padrón municipal

        </label>

        <div className={styles.inputConBoton}>

          <input
            id="buscar-padron"
            type="text"
            inputMode="numeric"
            placeholder="N.º de padrón"
            value={padron}
            autoComplete="off"
            onChange={(event) => {

              setPadron(
                event.target.value,
              );

              setErrorPadron(null);

            }}
          />

          <button
            type="submit"
            className={styles.btnBuscar}
            disabled={
              !padron.trim() ||
              buscandoPadron
            }
            title="Buscar padrón"
            aria-label="Buscar padrón"
          >

            {buscandoPadron
              ? '...'
              : <IconoBuscar />}

          </button>

        </div>

        {errorPadron && (

          <MensajeError
            mensaje={errorPadron}
          />

        )}

      </form>

      {/* ============================== */}
      {/* SELECTOR DE USOS PERMITIDOS   */}
      {/* ============================== */}

      <div
        className={styles.campoUso + (sugerirCompetencia ? ' ' + styles.campoSugerido : '')}
        ref={dropdownRef}
      >
        <label htmlFor="buscar-uso">Usos permitidos</label>
        <div className={styles.inputConBoton}>
          <input
            ref={inputUsoRef}
            id="buscar-uso"
            type="text"
            placeholder={parcela ? 'Buscar uso de esta parcela...' : 'Buscar uso permitido...'}
            value={dropdownAbierto ? busquedaUso : (usoSeleccionado?.nombre ?? '')}
            autoComplete="off"
            role="combobox"
            aria-expanded={dropdownAbierto}
            aria-autocomplete="list"
            aria-controls={dropdownAbierto ? 'resultados-usos' : undefined}
            aria-describedby={(sugerirCompetencia || sinUsosParcela) && !dropdownAbierto ? 'sugerencia-competencia' : undefined}
            disabled={!selectorDisponible}
            onFocus={abrirDropdown}
            onClick={abrirDropdown}
            onChange={(event) => {
              setBusquedaUso(event.target.value);
              setDropdownAbierto(true);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                abrirDropdown();
                requestAnimationFrame(() => {
                  dropdownRef.current?.querySelector<HTMLButtonElement>('[role="option"]')?.focus();
                });
              }
              if (event.key === 'Enter') {
                event.preventDefault();
                if (dropdownAbierto && actividadesFiltradas.length === 1) {
                  handleSeleccionarUso(actividadesFiltradas[0].key);
                }
              }
              if (event.key === 'Escape') {
                setDropdownAbierto(false);
              }
            }}
          />
          <button
            type="button"
            className={styles.btnDropdown}
            disabled={!selectorDisponible}
            onClick={handleToggleDropdown}
            aria-label={dropdownAbierto ? 'Cerrar usos permitidos' : 'Desplegar usos permitidos'}
            aria-expanded={dropdownAbierto}
            aria-controls={dropdownAbierto ? 'resultados-usos' : undefined}
          >
            <span className={dropdownAbierto ? styles.flechaAbierta : styles.flecha}>
              <IconoFlecha />
            </span>
          </button>
        </div>

        {sugerirCompetencia && !dropdownAbierto && (
          <div
            id="sugerencia-competencia"
            className={styles.sugerenciaCompetencia}
            role="status"
          >
            <strong>¿Querés analizar la competencia directa?</strong>
            <span>No seleccionaste un uso. Elegí uno de los permitidos para esta parcela.</span>
          </div>
        )}

        {sinUsosParcela && !dropdownAbierto && (
          <div
            id="sugerencia-competencia"
            className={styles.sugerenciaCompetencia}
            role="status"
          >
            No hay usos disponibles para la zona de esta parcela. No se activa la comparación.
          </div>
        )}

        {dropdownAbierto && (
          <div className={styles.dropdown}>
            <div className={styles.dropdownHeader}>
              {parcela && (
                <div className={styles.contextoUso}>
                  Usos de la parcela{zonaNombre ? ' · ' + zonaNombre : ''}
                </div>
              )}
              {actividadesFiltradas.length} usos encontrados
            </div>
            {claveActiva && (
              <button type="button" className={styles.btnQuitarUso} onClick={quitarUso}>
                {parcela ? 'Desactivar comparación' : 'Quitar filtro de uso'}
              </button>
            )}
            <div id="resultados-usos" role="listbox" aria-label="Usos permitidos disponibles">
              {actividadesFiltradas.length === 0 ? (
                <div className={styles.sinResultados} role="status">
                  {parcela && !actividades.length
                    ? 'No hay usos permitidos disponibles para la zona de esta parcela.'
                    : 'No se encontraron usos con esa búsqueda.'}
                </div>
              ) : actividadesFiltradas.map((actividad) => {
                const seleccionada = claveActiva === actividad.key;
                return (
                  <button
                    key={actividad.key}
                    type="button"
                    role="option"
                    aria-selected={seleccionada}
                    className={styles.opcionUso + (seleccionada ? ' ' + styles.opcionActiva : '')}
                    onClick={() => handleSeleccionarUso(actividad.key)}
                    onKeyDown={(event) => {
                      const elemento = event.currentTarget;
                      if (event.key === 'ArrowDown') {
                        event.preventDefault();
                        if (elemento.nextElementSibling instanceof HTMLButtonElement) {
                          elemento.nextElementSibling.focus();
                        }
                      }
                      if (event.key === 'ArrowUp') {
                        event.preventDefault();
                        if (elemento.previousElementSibling instanceof HTMLButtonElement) {
                          elemento.previousElementSibling.focus();
                        } else {
                          inputUsoRef.current?.focus();
                        }
                      }
                      if (event.key === 'Escape') {
                        event.preventDefault();
                        inputUsoRef.current?.focus();
                        setDropdownAbierto(false);
                      }
                    }}
                  >
                    <span className={styles.nombreUso}>{actividad.nombre}</span>
                    {!parcela && (
                      <span className={styles.cantidadZonas}>
                        {actividad.cantidadZonas} {actividad.cantidadZonas === 1 ? 'zona' : 'zonas'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ============================== */}
      {/* BOTÓN LIMPIAR                  */}
      {/* ============================== */}

      <SelectorAlquileres />

      <div className={styles.acciones}>

        <button
          type="button"
          className={styles.btnLimpiar}
          onClick={handleLimpiar}
          title="Limpiar búsquedas"
          aria-label="Limpiar búsquedas"
        >

          <IconoLimpiar />

          <span>Limpiar</span>

        </button>

      </div>

    </div>

  );

}

// ======================================
// MENSAJE DE ERROR FLOTANTE
// ======================================

function MensajeError({
  mensaje,
}: {
  mensaje: string;
}) {

  return (

    <div
      role="alert"
      style={{
        position: 'absolute',
        top: 'calc(100% + 8px)',
        left: 0,
        right: 0,
        zIndex: 60,
        padding: '10px 12px',
        border: '1px solid #fecaca',
        borderRadius: '8px',
        background: '#fef2f2',
        color: '#b91c1c',
        fontSize: '11px',
        lineHeight: 1.5,
        boxShadow: '0 4px 12px #00000012',
      }}
    >

      {mensaje}

    </div>

  );

}

// ======================================
// ICONOS SVG
// ======================================

function IconoBuscar() {

  return (

    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >

      <circle
        cx="11"
        cy="11"
        r="7"
      />

      <path d="m20 20-4-4" />

    </svg>

  );

}

function IconoFlecha() {

  return (

    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >

      <path d="m6 9 6 6 6-6" />

    </svg>

  );

}

function IconoLimpiar() {

  return (

    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >

      <path d="M3 12a9 9 0 1 1 3 6.7" />

      <path d="M3 20v-5h5" />

    </svg>

  );

}
