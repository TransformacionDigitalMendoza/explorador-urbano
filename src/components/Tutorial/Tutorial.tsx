import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { PASOS_TUTORIAL, type PasoTutorial } from './pasosTutorial';
import styles from './Tutorial.module.css';

type Rect = { left: number; top: number; width: number; height: number };
type Posicion = { left: number; top: number };
const MARGEN = 12;
const ESPACIO = 16;
const STORAGE_KEY = 'explorador-urbano:guia:v1';

export function mostrarTutorialAlInicio() {
  try { return sessionStorage.getItem(STORAGE_KEY) !== 'visto'; }
  catch { return true; }
}
export function recordarTutorial() {
  try { sessionStorage.setItem(STORAGE_KEY, 'visto'); }
  catch { /* el recorrido sigue disponible aunque no haya almacenamiento */ }
}

function visible(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement) || !el.getClientRects().length) return false;
  const r = el.getBoundingClientRect();
  const css = getComputedStyle(el);
  return css.visibility !== 'hidden' && css.display !== 'none' &&
    r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 &&
    r.top < window.innerHeight && r.left < window.innerWidth;
}

function buscarObjetivo(paso: PasoTutorial): HTMLElement | null {
  if (paso.selector) {
    const el = Array.from(document.querySelectorAll(paso.selector)).find(visible);
    if (el) {
      // Incluir etiqueta y lupa/desplegable al iluminar un buscador.
      const grupo = el.id === 'buscar-direccion' || el.id === 'buscar-padron' ? el.closest('form') :
        el.id === 'buscar-uso' ? el.parentElement?.parentElement :
        el.id === 'tipo-alquiler' ? el.parentElement : null;
      return visible(grupo ?? null) ? grupo as HTMLElement : el;
    }
  }
  if (paso.pestana) {
    const nav = document.querySelector('[aria-label="Tipo de resultado"]');
    const boton = Array.from(nav?.querySelectorAll('button') ?? [])
      .find(el => el.textContent?.trim().endsWith(paso.pestana!) && visible(el));
    if (boton) return boton;
    // En móvil las pestañas no existen visualmente hasta abrir Resultados.
    const desplegar = Array.from(document.querySelectorAll('[aria-label="Resultados de búsqueda"] button'))
      .find((el): el is HTMLElement => visible(el) && el.hasAttribute('aria-expanded'));
    if (desplegar) return desplegar;
    if (visible(nav)) return nav;
  }
  if (paso.alternativo) {
    const el = Array.from(document.querySelectorAll(paso.alternativo)).find(visible);
    if (el) return el;
  }
  return null;
}

function medir(el: HTMLElement, mapa: boolean): Rect | null {
  const r = el.getBoundingClientRect();
  // En vez de iluminar todo el mapa, mostrar la zona central navegable.
  const x = mapa ? r.width * .13 : -5;
  const y = mapa ? Math.max(r.height * .30, 15) : -5;
  let left = Math.max(0, r.left + x);
  let top = Math.max(0, r.top + y);
  let right = Math.min(window.innerWidth, r.right - x);
  let bottom = Math.min(window.innerHeight, mapa ? r.top + r.height * .66 : r.bottom - y);
  // No apuntar a regiones de controles que quedan ocultas por el buscador.
  if (mapa) {
    const barra = document.querySelector('[data-guia-topbar]')?.getBoundingClientRect();
    if (barra) top = Math.max(top, barra.bottom + 8);
  } else {
    // Recortar al contenedor desplazable cuando el objetivo está parcialmente visible.
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const css = getComputedStyle(p);
      const bounds = p.getBoundingClientRect();
      if (['hidden', 'auto', 'scroll', 'clip'].includes(css.overflowX)) {
        left = Math.max(left, bounds.left); right = Math.min(right, bounds.right);
      }
      if (['hidden', 'auto', 'scroll', 'clip'].includes(css.overflowY)) {
        top = Math.max(top, bounds.top); bottom = Math.min(bottom, bounds.bottom);
      }
    }
  }
  return right - left > 8 && bottom - top > 8 ?
    { left, top, width: right - left, height: bottom - top } : null;
}

function posicionar(rect: Rect | null, ancho: number, alto: number): Posicion {
  const w = window.innerWidth, h = window.innerHeight;
  const clamp = (n: number, max: number) => Math.max(MARGEN, Math.min(n, Math.max(MARGEN, max - MARGEN)));
  const centro = { left: clamp((w-ancho)/2, w-ancho), top: clamp((h-alto)/2, h-alto) };
  if (!rect) return centro;
  const cx = rect.left + rect.width/2, cy = rect.top + rect.height/2;
  const opciones = [
    { left: rect.left + rect.width + ESPACIO, top: clamp(cy-alto/2,h-alto) },
    { left: rect.left - ancho - ESPACIO, top: clamp(cy-alto/2,h-alto) },
    { left: clamp(cx-ancho/2,w-ancho), top: rect.top + rect.height + ESPACIO },
    { left: clamp(cx-ancho/2,w-ancho), top: rect.top - alto - ESPACIO },
  ].filter(p => p.left >= MARGEN && p.top >= MARGEN && p.left+ancho <= w-MARGEN && p.top+alto <= h-MARGEN);
  if (opciones.length) return opciones[0];
  // Pantallas pequeñas: priorizar que el texto y los botones estén enteros.
  return {left: centro.left, top: cy < h/2 ? clamp(h-alto-MARGEN,h-alto) : MARGEN};
}

export function Tutorial({ onCerrar }: { onCerrar: () => void }) {
  const [indice, setIndice] = useState(0);
  const [foco, setFoco] = useState<Rect | null>(null);
  const [pos, setPos] = useState<Posicion | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const tarjeta = useRef<HTMLElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const paso = PASOS_TUTORIAL[indice];
  const ultimo = indice === PASOS_TUTORIAL.length - 1;

  // El diálogo nativo bloquea el mapa y demás botones durante el recorrido.
  useLayoutEffect(() => {
    const d = dialogo.current;
    const previo = document.activeElement;
    if (!d) return;
    if (!d.open) d.showModal();
    return () => {
      if (d.open) d.close();
      if (previo instanceof HTMLElement && previo.isConnected) previo.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    titulo.current?.focus({ preventScroll: true });
    let frame = 0;
    let objetivoObservado: HTMLElement | null = null;
    const observar = new ResizeObserver(() => agendar());
    const calcular = () => {
      frame = 0;
      const objetivo = buscarObjetivo(paso);
      if (objetivo !== objetivoObservado) {
        if (objetivoObservado) observar.unobserve(objetivoObservado);
        if (objetivo) observar.observe(objetivo);
        objetivoObservado = objetivo;
      }
      const rect = objetivo ? medir(objetivo, Boolean(paso.mapa)) : null;
      setFoco(rect);
      if (tarjeta.current) {
        const t = tarjeta.current.getBoundingClientRect();
        setPos(posicionar(rect, t.width, t.height));
      }
    };
    function agendar() { if (!frame) frame = requestAnimationFrame(calcular); }
    if (tarjeta.current) observar.observe(tarjeta.current);
    const barra = document.querySelector('[data-guia-topbar]');
    if (barra) observar.observe(barra);
    const resultados = document.querySelector('[aria-label="Resultados de búsqueda"]');
    if (resultados) observar.observe(resultados);
    calcular();
    window.addEventListener('resize', agendar);
    window.addEventListener('scroll', agendar, true);
    // Las herramientas condicionales pueden aparecer tras cargar datos.
    const observer = new MutationObserver(agendar);
    const app = document.querySelector('[data-guia-app]');
    if (app) observer.observe(app, { childList: true, subtree: true });
    return () => {
      observar.disconnect();
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('resize', agendar);
      window.removeEventListener('scroll', agendar, true);
    };
  }, [paso]);

  const estiloTarjeta: CSSProperties = pos ? { left: pos.left, top: pos.top } : { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' };
  const regresar = () => setIndice(i => Math.max(0, i - 1));
  const avanzar = () => ultimo ? onCerrar() : setIndice(i => Math.min(PASOS_TUTORIAL.length - 1, i + 1));

  return createPortal(
    <dialog ref={dialogo} className={styles.dialogo} aria-labelledby="tutorial-titulo" aria-describedby="tutorial-texto"
      onCancel={e => { e.preventDefault(); onCerrar(); }}
      onKeyDown={e => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); regresar(); }
        if (e.key === 'ArrowRight') { e.preventDefault(); avanzar(); }
      }}>
      {foco ? <div className={styles.foco} style={foco} aria-hidden="true" /> :
        <div className={styles.oscurecer} aria-hidden="true" />}
      <section ref={tarjeta} className={styles.tarjeta} style={estiloTarjeta}>
        <div className={styles.encabezado}>
          <span className={styles.paso}>Recorrido guiado · {indice + 1} de {PASOS_TUTORIAL.length}</span>
          <button type="button" className={styles.cerrar} onClick={onCerrar} aria-label="Cerrar tutorial" title="Cerrar tutorial">×</button>
        </div>
        <div className={styles.progreso} role="progressbar" aria-label="Progreso del recorrido" aria-valuemin={0}
          aria-valuemax={PASOS_TUTORIAL.length} aria-valuenow={indice + 1}>
          <span style={{ width: ((indice + 1) / PASOS_TUTORIAL.length * 100) + '%' }} />
        </div>
        <h2 ref={titulo} id="tutorial-titulo" tabIndex={-1}>{paso.titulo}</h2>
        <p id="tutorial-texto">{paso.texto}</p>
        {paso.detalle && <p className={styles.detalle}>{paso.detalle}</p>}
        {paso.pestana && !foco && <p className={styles.detalle}>Encontrá esta herramienta en el panel Resultados, una vez seleccionada una parcela.</p>}
        <footer className={styles.acciones}>
          <button type="button" className={styles.omitir} onClick={onCerrar}>{ultimo ? 'Cerrar' : 'Omitir'}</button>
          <div className={styles.navegacion}>
            {indice > 0 && <button type="button" className={styles.anterior} onClick={regresar}>Atrás</button>}
            <button type="button" className={styles.primario} onClick={avanzar}>{ultimo ? 'Empezar a explorar' : indice === 0 ? 'Comenzar' : 'Siguiente'}{!ultimo && ' →'}</button>
          </div>
        </footer>
      </section>
    </dialog>,
    document.body,
  );
}
