export type PasoTutorial = {
  titulo: string;
  texto: string;
  detalle?: string;
  selector?: string;
  pestana?: string;
  alternativo?: string;
  mapa?: boolean;
};

export const PASOS_TUTORIAL: readonly PasoTutorial[] = [
  {
    titulo: 'Bienvenido al Explorador Urbano',
    texto: 'Conocé la Ciudad de Mendoza desde un mapa interactivo. Consultá parcelas, actividades permitidas, comercios, puntos de interés y alquileres en un solo lugar.',
    detalle: 'Te mostramos las herramientas principales. Podés saltar el recorrido o retomarlo desde el botón de ayuda.',
  },
  {
    titulo: 'Explorá el mapa',
    texto: 'Hacé clic sobre una parcela para conocer su zona, padrón, superficie y los usos permitidos. También podés arrastrar el mapa y acercarte con la rueda del mouse.',
    selector: '#mapa',
    mapa: true,
  },
  {
    titulo: 'Buscá por dirección',
    texto: 'Este buscador está pensado para localizar una propiedad ingresando su calle y altura.',
    detalle: 'Por el momento está en mantenimiento. Podés encontrar la parcela mediante su padrón o haciendo clic en el mapa.',
    selector: '#buscar-direccion',
  },
  {
    titulo: 'Consultá por padrón municipal',
    texto: 'Ingresá el número de padrón y presioná la lupa para localizar una parcela específica y consultar su información.',
    selector: '#buscar-padron',
  },
  {
    titulo: 'Encontrá zonas por actividad',
    texto: 'Escribí o desplegá un uso permitido para descubrir en qué zonas de la ciudad puede desarrollarse. Las zonas compatibles se resaltan y, al seleccionar una, se dibujan sus parcelas.',
    detalle: 'Si ya elegiste una parcela, el selector mostrará solo sus usos permitidos y podrás iniciar la comparación de competencia directa.',
    selector: '#buscar-uso',
  },
  {
    titulo: 'Buscá alquileres disponibles',
    texto: 'Elegí un tipo de propiedad para ver las ofertas ubicadas dentro de la Ciudad de Mendoza. Cuando se identifica la parcela correspondiente, se destaca en el mapa.',
    detalle: 'Podés seleccionar una oferta y después elegir un uso permitido para analizar el entorno comercial.',
    selector: '#tipo-alquiler',
  },
  {
    titulo: 'Cambiá la perspectiva del mapa',
    texto: 'Usá los controles para alternar entre la vista plana y los edificios 3D, acercarte, alejarte o volver a centrar el mapa en la ciudad.',
    selector: '[aria-label="Controles de vista del mapa"]',
    alternativo: '.maplibregl-ctrl-top-right',
  },
  {
    titulo: 'Usos permitidos',
    texto: 'En el panel de Resultados, esta pestaña informa qué actividades se permiten en la zona o parcela seleccionada.',
    pestana: 'Usos',
  },
  {
    titulo: 'Comercios y competencia directa',
    texto: 'Consultá los comercios cercanos, ajustá el radio de búsqueda y filtrá sus actividades. Para identificar competencia directa, primero elegí un uso permitido de la parcela.',
    detalle: 'Los puntos verdes indican competencia directa; cuando se identifica su parcela, esta se dibuja y se destaca. Sin un uso seleccionado, no se calcula competencia directa.',
    selector: '[aria-label="Radio de búsqueda comercial"]',
    pestana: 'Comercios',
  },
  {
    titulo: 'Estadísticas del entorno comercial',
    texto: 'Al consultar comercios de una parcela, la barra inferior resume la cantidad de establecimientos, la competencia directa y su antigüedad. Desplegala para analizar las actividades y aplicar filtros.',
    selector: '[aria-label="Estadísticas comerciales"] > button',
    pestana: 'Comercios',
  },
  {
    titulo: 'Puntos de interés (POI)',
    texto: 'Activá las categorías que quieras consultar y ajustá el radio para conocer los servicios, equipamientos y otros puntos de interés próximos a una parcela.',
    selector: '[aria-label="Radio de búsqueda POI"]',
    pestana: 'POI',
  },
  {
    titulo: 'Indicadores urbanos y volumetría',
    texto: 'El botón i de una parcela o la pestaña Indicadores permite consultar el FOS, la altura máxima, el basamento y los retiros, con una simulación 3D y una planta de ocupación del suelo.',
    detalle: 'La volumetría es orientativa: no sustituye la interpretación de la normativa ni certifica la edificabilidad.',
    selector: '[aria-label="Consultar indicadores urbanos"]',
    pestana: 'Indicadores',
  },
  {
    titulo: 'Información de los alquileres',
    texto: 'Si una parcela coincide con una oferta, aparece el icono de una casa junto al indicador urbano. La pestaña Alquileres muestra los datos disponibles de la propiedad y el enlace al anuncio original.',
    pestana: 'Alquileres',
  },
  {
    titulo: 'Reiniciá tu exploración',
    texto: 'Limpiar elimina las búsquedas y filtros activos. También podés usar Resetear en Resultados para comenzar una nueva consulta.',
    selector: '[aria-label="Limpiar búsquedas"]',
    alternativo: '[aria-label="Resultados de búsqueda"] button',
  },
  {
    titulo: '¡Hacé click en el mapa y empezá a explorar!',
    texto: 'Ya conocés las herramientas principales. Seleccioná una parcela y descubrí las posibilidades que ofrece la Ciudad de Mendoza.',
    selector: '#mapa',
    mapa: true,
  },
];
