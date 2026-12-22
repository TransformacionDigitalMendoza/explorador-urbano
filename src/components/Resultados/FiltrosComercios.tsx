
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useComercios } from '../../state/ComerciosContext';
import { normalizarTexto } from '../../utils/text';

import type {
  ActividadComercial,
} from '../../utils/comercios';

import styles from './FiltrosComercios.module.css';

export function FiltrosComercios() {

  const {
    actividadesDisponibles,
    filtrosActivos,
    aplicarFiltros,
    limpiarFiltros,
    alternarFiltro,
    estado,
    comercios,
    comerciosTotales,
  } = useComercios();

  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const [abierto, setAbierto] =
    useState(false);

  const [busqueda, setBusqueda] =
    useState('');

  const [seleccion, setSeleccion] =
    useState<Set<string>>(() => new Set());

  const actividadesFiltradas = useMemo(() => {

    const texto = normalizarTexto(busqueda);

    return actividadesDisponibles.filter(
      (actividad) =>
        actividad.key.includes(texto),
    );

  }, [actividadesDisponibles, busqueda]);

  const competencia =
    actividadesFiltradas.filter(
      (a) => a.tieneCompetencia,
    );

  const otros =
    actividadesFiltradas.filter(
      (a) => !a.tieneCompetencia,
    );

  useEffect(() => {

    const dialog = dialogRef.current;

    if (!dialog) return;

    if (abierto && !dialog.open) {
      dialog.showModal();
    }

    if (!abierto && dialog.open) {
      dialog.close();
    }

  }, [abierto]);

  function abrirModal() {
    setBusqueda('');
    setSeleccion(new Set(filtrosActivos));
    setAbierto(true);
  }

  function cerrarModal() {
    setAbierto(false);
  }

  function alternarActividad(key: string) {

    setSeleccion((actual) => {

      const siguiente = new Set(actual);

      if (siguiente.has(key)) {
        siguiente.delete(key);
      } else {
        siguiente.add(key);
      }

      return siguiente;
    });
  }

  function seleccionarTodas() {
    setSeleccion(
      new Set(
        actividadesDisponibles.map(
          (actividad) => actividad.key,
        ),
      ),
    );
  }

  function deseleccionarTodas() {
    setSeleccion(new Set());
  }

  function confirmarFiltros() {

    aplicarFiltros(
      Array.from(seleccion),
    );

    cerrarModal();
  }

  return (
    <>

      <div className={styles.acciones}>

        <button
          type="button"
          className={styles.btnFiltros}
          onClick={abrirModal}
          disabled={
            estado !== 'ready' ||
            !actividadesDisponibles.length
          }
        >
          Filtrar actividades

          {filtrosActivos.size > 0 && (
            <span className={styles.badge}>
              {filtrosActivos.size}
            </span>
          )}

        </button>

        <button
          type="button"
          className={styles.btnLimpiar}
          onClick={limpiarFiltros}
          disabled={!filtrosActivos.size}
          title="Limpiar filtros"
          aria-label="Limpiar filtros comerciales"
        >
          ×
        </button>

      </div>

      {filtrosActivos.size > 0 && (

        <div className={styles.filtrosActivos}>

          <strong>
            {comercios.length} de
            {' '}{comerciosTotales.length} comercios
          </strong>

          <div className={styles.chips}>

            {actividadesDisponibles
              .filter((a) =>
                filtrosActivos.has(a.key),
              )
              .map((actividad) => (

                <button
                  key={actividad.key}
                  type="button"
                  className={styles.chip}
                  onClick={() =>
                    alternarFiltro(actividad.key)
                  }
                >
                  {actividad.nombre} ×
                </button>

              ))}

          </div>

        </div>

      )}

      <dialog
        ref={dialogRef}
        className={styles.modal}
        onClose={cerrarModal}
        onCancel={cerrarModal}
        aria-labelledby="tituloFiltrosComerciales"
      >

        <div className={styles.modalHeader}>

          <div>

            <h2 id="tituloFiltrosComerciales">
              Filtrar por actividad comercial
            </h2>

            <p>
              Seleccioná las actividades
              que querés visualizar.
            </p>

          </div>

          <button
            type="button"
            className={styles.cerrar}
            onClick={cerrarModal}
            aria-label="Cerrar modal"
          >
            ×
          </button>

        </div>

        <div className={styles.controles}>

          <input
            type="search"
            className={styles.buscador}
            value={busqueda}
            onChange={(event) =>
              setBusqueda(event.target.value)
            }
            placeholder="Buscar actividad..."
            aria-label="Buscar actividad comercial"
          />

          <div className={styles.seleccionAcciones}>

            <button
              type="button"
              onClick={seleccionarTodas}
            >
              ✓ Todas
            </button>

            <button
              type="button"
              onClick={deseleccionarTodas}
            >
              × Ninguna
            </button>

            <span>
              {seleccion.size} seleccionadas
            </span>

          </div>

        </div>

        <div className={styles.lista}>

          <GrupoActividades
            titulo="Competencia directa"
            actividades={competencia}
            seleccion={seleccion}
            onToggle={alternarActividad}
            verde
          />

          <GrupoActividades
            titulo="Otros comercios"
            actividades={otros}
            seleccion={seleccion}
            onToggle={alternarActividad}
          />

          {!actividadesFiltradas.length && (
            <p className={styles.mensaje}>
              No se encontraron actividades.
            </p>
          )}

        </div>

        <footer className={styles.footer}>

          <button
            type="button"
            className={styles.btnCancelar}
            onClick={cerrarModal}
          >
            Cancelar
          </button>

          <button
            type="button"
            className={styles.btnAplicar}
            onClick={confirmarFiltros}
          >
            Aplicar filtros
          </button>

        </footer>

      </dialog>

    </>
  );
}

function GrupoActividades({
  titulo,
  actividades,
  seleccion,
  onToggle,
  verde = false,
}: {
  titulo: string;
  actividades: ActividadComercial[];
  seleccion: Set<string>;
  onToggle: (key: string) => void;
  verde?: boolean;
}) {

  if (!actividades.length) return null;

  return (
    <section className={styles.grupo}>

      <div
        className={`${styles.grupoHeader} ${
          verde ? styles.grupoVerde : ''
        }`}
      >
        <strong>{titulo}</strong>
        <span>{actividades.length}</span>
      </div>

      {actividades.map((actividad) => (

        <label
          key={actividad.key}
          className={styles.actividad}
        >

          <input
            type="checkbox"
            checked={seleccion.has(actividad.key)}
            onChange={() =>
              onToggle(actividad.key)
            }
          />

          <span className={styles.nombre}>
            {actividad.nombre}
          </span>

          <span className={styles.cantidad}>
            {actividad.cantidad}
          </span>

        </label>

      ))}

    </section>
  );
}
