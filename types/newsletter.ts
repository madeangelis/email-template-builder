export interface Encabezado {
  titulo: string;
  subtitulo: string;
  sitioWeb: string;
  edicion: string;
  mes: string;
  anio: string;
}

export interface Editorial {
  titulo: string;
  /**
   * Línea destacada (negrita, centrada) entre el título y el cuerpo,
   * ej. "25 de Noviembre, Día Internacional de la Eliminación de la
   * Violencia contra las Mujeres". Opcional: no todas las ediciones la traen.
   * Texto plano (se escapa al exportar).
   */
  subtitulo?: string;
  parrafos: string[];
  firmaNombre: string;
  firmaEmail?: string;
  firmaCargo: string;
}

export interface Noticia {
  id: string;
  pais?: string;
  titulo: string;
  fuente?: string;
  texto: string;
  link: string;
  linkTexto: string;
}

export interface UltimasActualizaciones {
  texto: string;
  link: string;
  linkTexto: string;
}

export interface LibroRecomendado {
  seccionTitulo: string;
  subtitulo?: string;
  autor: string;
  linkDescarga: string;
  textoLink: string;
}

export interface Corresponsal {
  id: string;
  pais: string;
  nombre: string;
  email: string;
}

export interface NotaEditora {
  texto: string;
  emailCoordinadora: string;
  corresponsales: Corresponsal[];
}

export interface Footer {
  sitioWeb: string;
  editoraResponsableNombre: string;
  editoraResponsableEmail: string;
  editoraResponsableCargo: string;
  mensajeSuscripcion: string;
  linkBajaSuscripcion: string;
}

/**
 * Cómo se dibuja una sección de noticias en el mail:
 * - "destacadas": un bloque con título (y rótulo opcional) arriba y las
 *   noticias agrupadas debajo. Formato de "Internacionales" y de los Especiales.
 * - "regionales": título propio y una tarjeta por noticia, con badge de país.
 */
export type EstiloSeccion = "destacadas" | "regionales";

/**
 * Sección de noticias dinámica. Una edición puede traer cualquier cantidad
 * (ej. "Especial 25N" + "Regionales", o "Internacionales" + "Regionales").
 */
export interface SeccionNoticias {
  id: string;
  titulo: string;
  /** Rótulo chico en mayúsculas sobre el título (ej. "Últimas actualizaciones"). Opcional. */
  eyebrow?: string;
  estilo: EstiloSeccion;
  noticias: Noticia[];
}

/**
 * Textos y assets fijos de la plantilla que el .docx nunca trae. Los títulos
 * de las secciones de noticias ya no están acá: viven en cada SeccionNoticias.
 * El merge tag de desuscripción y los UTM quedan fuera a propósito (ver htmlGenerator).
 */
export interface PlantillaChrome {
  eyebrowNotaEditora: string;
  tituloFooterRLG: string;
  /** Color de los títulos del footer (hex o rgba). Por defecto, el gris definido en la plantilla. */
  colorTitulosFooter: string;
  logoUrl: string;
  imagenLibroUrl: string;
}

export interface Newsletter {
  encabezado: Encabezado;
  editorial: Editorial;
  secciones: SeccionNoticias[];
  ultimasActualizaciones: UltimasActualizaciones;
  libroRecomendado: LibroRecomendado;
  notaEditora: NotaEditora;
  footer: Footer;
  chrome: PlantillaChrome;
}

export interface ParseWarning {
  mensaje: string;
  contexto?: string;
}

export interface ParseResult {
  newsletter: Newsletter;
  warnings: ParseWarning[];
}
