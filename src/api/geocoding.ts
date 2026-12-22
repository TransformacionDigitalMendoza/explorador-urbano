
const CP5500_BOUNDS = {
  minLat: -32.93,
  maxLat: -32.845,
  minLng: -68.92,
  maxLng: -68.79,
};

interface ResultadoNominatim {
  lat: string;
  lon: string;
  display_name: string;
}

export interface DireccionEncontrada {
  lat: number;
  lng: number;
  nombre: string;
}

function estaEnArea(lat: number, lng: number): boolean {
  return (
    lat >= CP5500_BOUNDS.minLat &&
    lat <= CP5500_BOUNDS.maxLat &&
    lng >= CP5500_BOUNDS.minLng &&
    lng <= CP5500_BOUNDS.maxLng
  );
}

export async function geocodificarDireccion(
  direccion: string,
  signal?: AbortSignal,
): Promise<DireccionEncontrada> {
  const texto = direccion.trim();

  if (!texto) {
    throw new Error('Ingresá una dirección.');
  }

  const viewbox = [
    CP5500_BOUNDS.minLng,
    CP5500_BOUNDS.maxLat,
    CP5500_BOUNDS.maxLng,
    CP5500_BOUNDS.minLat,
  ].join(',');

  const params = new URLSearchParams({
    format: 'json',
    q: `${texto}, Mendoza 5500, Argentina`,
    limit: '8',
    bounded: '1',
    viewbox,
    countrycodes: 'ar',
  });

  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?${params}`,
    {
      signal,
      headers: {
        Accept: 'application/json',
      },
    },
  );

  if (!response.ok) {
    throw new Error(
      'No se pudo consultar el servicio de direcciones.',
    );
  }

  const resultados: ResultadoNominatim[] =
    await response.json();

  const resultado = resultados.find((item) =>
    estaEnArea(Number(item.lat), Number(item.lon)),
  );

  if (!resultado) {
    throw new Error(
      'No se encontró la dirección en el área de búsqueda.',
    );
  }

  return {
    lat: Number(resultado.lat),
    lng: Number(resultado.lon),
    nombre: resultado.display_name.split(',')[0],
  };
}
