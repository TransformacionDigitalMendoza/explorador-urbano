
import { area } from '@turf/turf';

import type {
  ParcelaFeature,
  IndicadorUrbano,
} from '../api/types';

export function convertirNumero(
  valor: unknown,
): number | null {
  if (
    valor === null ||
    valor === undefined ||
    valor === ''
  ) {
    return null;
  }

  const numero = Number(
    String(valor).trim().replace(',', '.'),
  );

  return Number.isFinite(numero)
    ? numero
    : null;
}

// ======================================
// SUPERFICIE DE LA PARCELA
// ======================================

export function calcularSuperficieParcela(
  parcela: ParcelaFeature | null,
): number | null {
  if (!parcela) return null;

  const props = parcela.properties;

  const superficie = convertirNumero(
    props.superficie ?? props.SUPERFICIE,
  );

  if (superficie !== null && superficie > 0) {
    return Math.round(superficie);
  }

  const areaRegistrada = convertirNumero(
    props.area_m2 ?? props.AREA_M2,
  );

  if (areaRegistrada !== null && areaRegistrada > 0) {
    return Math.round(areaRegistrada);
  }

  // Si no existe superficie registrada,
  // calcularla mediante la geometría.

  try {
    const superficieCalculada = area(parcela);

    return superficieCalculada > 0
      ? Math.round(superficieCalculada)
      : null;

  } catch {
    return null;
  }
}

// ======================================
// INTERPRETACIÓN DE RANGOS
// ======================================

export function superficieMatcheaRango(
  superficie: number,
  rango: unknown,
): boolean {
  if (rango === null || rango === undefined) {
    return false;
  }

  const texto = String(rango)
    .toLowerCase()
    .replace(/m²|m2/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!texto) return false;

  const numero = '([\\d.,]+)';

  const maximo = texto.match(
    new RegExp(
      `^(?:-|hasta|menor a)\\s*${numero}$`,
    ),
  );

  if (maximo) {
    const limite = convertirNumero(maximo[1]);

    return limite !== null &&
      superficie <= limite;
  }

  const minimo = texto.match(
    new RegExp(
      `^(?:\\+|mayor a|más de|mas de)\\s*${numero}$`,
    ),
  );

  if (minimo) {
    const limite = convertirNumero(minimo[1]);

    return limite !== null &&
      superficie > limite;
  }

  const entre = texto.match(
    new RegExp(
      `^(?:de\\s+)?${numero}\\s+a\\s+${numero}$`,
    ),
  );

  if (entre) {
    const desde = convertirNumero(entre[1]);
    const hasta = convertirNumero(entre[2]);

    return (
      desde !== null &&
      hasta !== null &&
      superficie >= desde &&
      superficie <= hasta
    );
  }

  const exacto = convertirNumero(texto);

  if (exacto !== null) {
    return Math.abs(superficie - exacto) < 0.1;
  }

  return false;
}

// ======================================
// SELECCIÓN DEL INDICADOR CORRESPONDIENTE
// ======================================

export function seleccionarIndicador(
  registros: IndicadorUrbano[],
  superficie: number | null,
): IndicadorUrbano | null {

  if (!registros.length) return null;

  if (superficie !== null) {

    // Primero buscar por rango numérico.

    const porRango = registros.find((registro) => {
      const minimo = convertirNumero(
        registro.rango_min,
      );

      const maximo = convertirNumero(
        registro.rango_max,
      );

      if (minimo === null || maximo === null) {
        return false;
      }

      return (
        superficie >= minimo &&
        superficie <= maximo
      );
    });

    if (porRango) return porRango;

    // Buscar por descripción textual del rango.

    const porTexto = registros.find((registro) =>
      superficieMatcheaRango(
        superficie,
        registro.superficie,
      ),
    );

    if (porTexto) return porTexto;
  }

  // Usar un registro general únicamente
  // si no tiene restricciones de superficie.

  const generales = registros.filter((registro) =>
    !String(registro.superficie ?? '').trim() &&
    convertirNumero(registro.rango_min) === null &&
    convertirNumero(registro.rango_max) === null,
  );

  return generales.length === 1
    ? generales[0]
    : null;
}
