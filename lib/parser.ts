import type {
  Corresponsal,
  Editorial,
  Encabezado,
  Footer,
  LibroRecomendado,
  EstiloSeccion,
  Newsletter,
  Noticia,
  NotaEditora,
  ParseResult,
  ParseWarning,
  PlantillaChrome,
  SeccionNoticias,
  UltimasActualizaciones,
} from "@/types/newsletter";
import { sanitizeInlineHtml, stripInlineHtml } from "@/lib/sanitize";

type RunType = "text" | "strong" | "link";

interface Run {
  type: RunType;
  text: string;
  href?: string;
}

interface Block {
  tag: string;
  runs: Run[];
  text: string;
}

function domToBlocks(container: HTMLElement): Block[] {
  const blockNodes = Array.from(
    container.querySelectorAll("p, h1, h2, h3")
  ) as HTMLElement[];

  return blockNodes.map((node) => {
    const runs: Run[] = [];

    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent ?? "";
        if (text.length > 0) runs.push({ type: "text", text });
        return;
      }

      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();

      if (tag === "strong" || tag === "b") {
        const text = el.textContent ?? "";
        if (text.length > 0) runs.push({ type: "strong", text });
        return;
      }

      if (tag === "a") {
        const href = el.getAttribute("href") ?? "";
        const text = el.textContent ?? "";
        if (href || text) runs.push({ type: "link", text, href });
        return;
      }

      const text = el.textContent ?? "";
      if (text.length > 0) runs.push({ type: "text", text });
    });

    return {
      tag: node.tagName.toLowerCase(),
      runs,
      text: (node.textContent ?? "").trim(),
    };
  });
}

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function startsWithNormalized(text: string, prefix: string): boolean {
  return normalize(text).startsWith(normalize(prefix));
}

function getTrailingLeerMasRun(block: Block): Run | null {
  const last = block.runs[block.runs.length - 1];
  if (!last || last.type !== "link") return null;
  const normalized = normalize(last.text).replace(/[.\u2026]+$/, "").trim();
  return normalized.startsWith("leer mas") ? last : null;
}

/**
 * Un bloque es noticia si termina en link "Leer más…" Y además tiene
 * ALGUNA señal de énfasis en el título: negrita (caso normal) o el
 * propio bloque siendo un heading h1/h2/h3 (caso de mistipeo, visto
 * en la edición de referencia: 3 noticias quedaron como Heading1 sin
 * negrita interna porque el énfasis lo da el estilo del párrafo).
 */
function isNoticiaBlock(block: Block): boolean {
  const hasStrong = block.runs.some((r) => r.type === "strong" && r.text.trim());
  const isHeadingTag = block.tag === "h1" || block.tag === "h2" || block.tag === "h3";
  return (hasStrong || isHeadingTag) && getTrailingLeerMasRun(block) !== null;
}

function splitFuenteYTexto(body: string): { fuente?: string; texto: string } {
  // Si el punto del título quedó fuera de la negrita, el cuerpo arranca con ". gob.mx. ...":
  // se ignora esa puntuación suelta solo para detectar la fuente.
  const match = body.replace(/^[\s.]+/, "").match(/^([\w.-]+\.[a-zA-Z]{2,4})\.\s+([\s\S]+)$/);
  if (!match) return { texto: body.trim() };
  return { fuente: match[1].trim(), texto: match[2].trim() };
}

/**
 * Fallback para bloques SIN negrita interna (título no delimitado por
 * <strong>, como los 3 casos de Heading1 mal tipeados). Se detecta el
 * límite título/fuente/cuerpo buscando el primer token con forma de
 * dominio ("algo.com") seguido de punto — el mismo patrón "fuente"
 * que separa título de cuerpo en el resto del documento.
 */
function splitTituloFuenteTextoSinNegrita(
  fullText: string
): { titulo: string; fuente?: string; texto: string } {
  const match = fullText.match(
    /^([\s\S]+?)\.\s+([\w.-]+\.[a-zA-Z]{2,4})\.\s+([\s\S]+)$/
  );
  if (!match) return { titulo: fullText.trim(), texto: "" };
  return {
    titulo: match[1].trim(),
    fuente: match[2].trim(),
    texto: match[3].trim(),
  };
}

/**
 * Países que se reconocen aunque falte el punto después del nombre
 * ("PARAGUAY envejece: ..."). Lista cerrada a propósito: es determinística
 * y evita confundir siglas (ONU, OMS) con países.
 */
const PAISES_CONOCIDOS = [
  "Argentina", "Bolivia", "Brasil", "Chile", "Colombia", "Costa Rica", "Cuba",
  "Ecuador", "El Salvador", "España", "Estados Unidos", "Guatemala", "Haití",
  "Honduras", "México", "Nicaragua", "Panamá", "Paraguay", "Perú", "Portugal",
  "Puerto Rico", "República Dominicana", "Uruguay", "Venezuela",
];
const PAIS_POR_NOMBRE_NORMALIZADO = new Map(PAISES_CONOCIDOS.map((p) => [normalize(p), p]));

/**
 * Separa el país del título. Dos convenciones del boletín:
 *  1. "PAÍS. Resto del título" → el país va aparte, el título queda sin prefijo.
 *  2. "PAÍS resto del título" (sin punto, el país es parte de la oración): si es
 *     un país conocido se usa como badge y el título conserva el nombre en
 *     formato normal ("Paraguay envejece: ...").
 */
function splitPaisYTitulo(titulo: string): { pais?: string; titulo: string } {
  const conPunto = titulo.match(/^([A-ZÁÉÍÓÚÑ]{2,}(?:\s[A-ZÁÉÍÓÚÑ]{2,})*)\.\s*([\s\S]+)$/);
  if (conPunto) return { pais: conPunto[1].trim(), titulo: conPunto[2].trim() };

  const sinPunto = titulo.match(/^([A-ZÁÉÍÓÚÑ]{2,}(?:\s[A-ZÁÉÍÓÚÑ]{2,})*)\s+(\S[\s\S]*)$/);
  if (sinPunto) {
    const canonico = PAIS_POR_NOMBRE_NORMALIZADO.get(normalize(sinPunto[1]));
    if (canonico) return { pais: sinPunto[1].trim(), titulo: `${canonico} ${sinPunto[2].trim()}` };
  }
  return { titulo };
}

function parseNoticiaBlock(block: Block, id: string): Noticia {
  const leerMasRun = getTrailingLeerMasRun(block)!;
  const contentRuns = block.runs.slice(0, block.runs.length - 1);
  const hasStrongRun = contentRuns.some((r) => r.type === "strong" && r.text.trim());

  let tituloCompleto: string;
  let fuente: string | undefined;
  let texto: string;

  if (hasStrongRun) {
    // Caso normal: la negrita delimita explícitamente el título.
    let phase: "titulo" | "cuerpo" = "titulo";
    let tituloRaw = "";
    let cuerpoRaw = "";

    for (const run of contentRuns) {
      if (phase === "titulo") {
        if (run.type === "strong") {
          tituloRaw += run.text;
          continue;
        }
        if (run.text.trim() === "") continue;
        phase = "cuerpo";
        cuerpoRaw += run.text;
        continue;
      }
      cuerpoRaw += run.text;
    }

    tituloCompleto = tituloRaw.replace(/\s+/g, " ").trim();
    const split = splitFuenteYTexto(cuerpoRaw.replace(/\s+/g, " ").trim());
    fuente = split.fuente;
    texto = split.texto;
  } else {
    // Caso sin negrita (ej. Heading1 mal tipeado): se infiere el límite
    // título/fuente/cuerpo por el patrón de dominio (ver función).
    const fullText = contentRuns
      .map((r) => r.text)
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    const split = splitTituloFuenteTextoSinNegrita(fullText);
    tituloCompleto = split.titulo;
    fuente = split.fuente;
    texto = split.texto;
  }

  const { pais, titulo } = splitPaisYTitulo(tituloCompleto);

  return {
    id,
    pais,
    titulo,
    fuente,
    texto,
    link: leerMasRun.href ?? "",
    linkTexto: leerMasRun.text.trim(),
  };
}

function isSoleLinkBlock(block: Block): Run | null {
  const meaningful = block.runs.filter((r) => r.text.trim() !== "");
  if (meaningful.length === 1 && meaningful[0].type === "link") {
    return meaningful[0];
  }
  return null;
}

function firstStrongText(block: Block): string {
  return block.runs.find((r) => r.type === "strong")?.text.trim() ?? "";
}

function firstTextRun(block: Block): string {
  return block.runs.find((r) => r.type === "text")?.text.trim() ?? "";
}

/** Escape mínimo para reconstruir HTML crudo a partir de runs. */
function escapeHtmlLocal(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Reconstruye HTML en línea a partir de los runs de un bloque
 * (negrita → <strong>, link → <a href>, texto → escapado). El
 * resultado se pasa siempre por sanitizeInlineHtml antes de guardarse
 * — esta función solo arma la estructura, no es la capa de seguridad.
 */
function runsToRawHtml(runs: Run[]): string {
  return runs
    .map((r) => {
      if (r.type === "strong") return `<strong>${escapeHtmlLocal(r.text)}</strong>`;
      if (r.type === "link") {
        const href = escapeHtmlLocal(r.href ?? "");
        return `<a href="${href}">${escapeHtmlLocal(r.text)}</a>`;
      }
      return escapeHtmlLocal(r.text);
    })
    .join("");
}

/**
 * Extrae mes y año de la línea de edición ("...de Julio de 2026").
 * Se usan más adelante para calcular el utm_id de cada edición sin
 * tener que re-parsear el texto completo en el generador de HTML.
 */
function extractMesAnio(edicion: string): { mes: string; anio: string } {
  const match = edicion.match(/de\s+([a-záéíóúñ]+)\s+de\s+(\d{4})/i);
  if (!match) return { mes: "", anio: "" };
  return { mes: normalize(match[1]), anio: match[2] };
}

/* ------------------------------------------------------------------ */
/* Marcadores y títulos de sección                                     */
/*                                                                      */
/* El documento ya no se recorre con una secuencia rígida: las partes  */
/* conocidas se reconocen por su contenido (marcadores) y cualquier    */
/* título de sección nuevo ("Especial 25N", "Especial 8M"...) abre una */
/* sección propia. Lo que no se pueda clasificar queda como warning.   */
/* ------------------------------------------------------------------ */

function textoMarcador(block: Block): string {
  return firstStrongText(block) || block.text;
}

const esMarcadorLibro = (b: Block) => startsWithNormalized(textoMarcador(b), "opcion por la vejez");
const esMarcadorNota = (b: Block) => startsWithNormalized(textoMarcador(b), "nota de la editora");
const esMarcadorUltimas = (b: Block) => startsWithNormalized(firstStrongText(b), "ultimas actualizaciones");
const esMarcador = (b: Block) => esMarcadorLibro(b) || esMarcadorNota(b) || esMarcadorUltimas(b);

function runsSignificativos(block: Block): Run[] {
  return block.runs.filter((r) => r.text.trim() !== "");
}

function esSoloNegrita(block: Block): boolean {
  const runs = runsSignificativos(block);
  return runs.length > 0 && runs.every((r) => r.type === "strong");
}

/** Párrafo corto en negrita (o con estilo de encabezado), sin links ni cuerpo. */
function esTituloDeSeccion(block: Block): boolean {
  const runs = runsSignificativos(block);
  if (runs.length === 0 || runs.some((r) => r.type === "link")) return false;
  const esEncabezadoWord = block.tag === "h1" || block.tag === "h2" || block.tag === "h3";
  return (esSoloNegrita(block) || esEncabezadoWord) && block.text.length <= 140;
}

/* ------------------------------------------------------------------ */
/* Parser principal                                                    */
/* ------------------------------------------------------------------ */

export function parseNewsletterHtml(html: string): ParseResult {
  const container = document.createElement("div");
  container.innerHTML = html;
  const blocks = domToBlocks(container);
  const warnings: ParseWarning[] = [];

  let i = 0;
  const next = () => blocks[i++];
  const peek = () => blocks[i];

  /* --- Encabezado (4 líneas fijas) --- */
  const tituloBlock = next();
  const subtituloBlock = next();
  const sitioWebBlock = next();
  const edicionBlock = next();
  const edicionTexto = edicionBlock?.text ?? "";
  const { mes, anio } = extractMesAnio(edicionTexto);

  const encabezado: Encabezado = {
    titulo: tituloBlock?.text ?? "",
    subtitulo: subtituloBlock?.text ?? "",
    sitioWeb: sitioWebBlock?.text ?? "",
    edicion: edicionTexto,
    mes,
    anio,
  };

  /* --- Editorial: título, subtítulo destacado opcional, párrafos y firma --- */
  const editorialTituloBlock = next();
  if (!editorialTituloBlock || !startsWithNormalized(editorialTituloBlock.text, "editorial")) {
    warnings.push({
      mensaje: "No se encontró el título de la Editorial en la posición esperada.",
      contexto: editorialTituloBlock?.text,
    });
  }

  const parrafos: string[] = [];
  let subtitulo: string | undefined;
  let esPrimerParrafo = true;

  while (
    peek() &&
    !esMarcador(peek()) &&
    !isSoleLinkBlock(peek())?.href?.startsWith("mailto:") &&
    !isNoticiaBlock(peek())
  ) {
    const block = next();
    const htmlParrafo = sanitizeInlineHtml(runsToRawHtml(block.runs));
    const textoParrafo = stripInlineHtml(htmlParrafo);
    if (!textoParrafo) continue;

    // Una primera línea toda en negrita es la frase destacada de la editorial
    // (ej. "25 de Noviembre, Día Internacional..."), no un párrafo del cuerpo.
    if (esPrimerParrafo && esSoloNegrita(block)) {
      subtitulo = textoParrafo;
    } else {
      parrafos.push(htmlParrafo);
    }
    esPrimerParrafo = false;
  }

  let firmaNombre = "";
  let firmaEmail: string | undefined;
  let firmaCargo = "";

  const firmaLink = peek() ? isSoleLinkBlock(peek()) : null;
  if (firmaLink?.href?.startsWith("mailto:")) {
    next();
    firmaNombre = firmaLink.text.trim();
    firmaEmail = firmaLink.href.replace("mailto:", "").trim();

    const candidato = peek();
    if (candidato && !isNoticiaBlock(candidato) && !esMarcador(candidato) && !esTituloDeSeccion(candidato)) {
      firmaCargo = next().text;
    }
  } else {
    warnings.push({ mensaje: "No se encontró la firma de la Editorial (link mailto)." });
  }

  const editorial: Editorial = {
    titulo: editorialTituloBlock?.text ?? "",
    subtitulo,
    parrafos,
    firmaNombre,
    firmaEmail,
    firmaCargo,
  };

  /* --- Secciones de noticias (hasta "Opción por la Vejez" o la Nota) ---
   *
   * Reglas:
   *  - Un título de sección (negrita sola) abre una sección con ese título.
   *  - Noticias sin título previo abren la sección por defecto:
   *    antes de "Últimas Actualizaciones" → "Internacionales" (con su rótulo);
   *    después → "Regionales".
   *  - "Últimas Actualizaciones" cierra la sección en curso: lo que sigue es regional.
   */
  const secciones: SeccionNoticias[] = [];
  let actual: SeccionNoticias | null = null;
  let ultimasActualizaciones: UltimasActualizaciones = { texto: "", link: "", linkTexto: "" };
  let ultimasEncontradas = false;

  const abrirSeccion = (titulo: string | null): SeccionNoticias => {
    const estilo: EstiloSeccion = ultimasEncontradas ? "regionales" : "destacadas";
    const seccion: SeccionNoticias = {
      id: `seccion-${secciones.length + 1}`,
      titulo: titulo ?? (ultimasEncontradas ? "Regionales" : "Internacionales"),
      eyebrow: titulo === null && !ultimasEncontradas ? "Últimas actualizaciones" : undefined,
      estilo,
      noticias: [],
    };
    secciones.push(seccion);
    return seccion;
  };

  while (peek() && !esMarcadorLibro(peek()) && !esMarcadorNota(peek())) {
    const block = next();

    if (esMarcadorUltimas(block)) {
      const link = block.runs.find((r) => r.type === "link");
      ultimasActualizaciones = {
        texto: firstStrongText(block) || "Últimas Actualizaciones:",
        link: link?.href ?? "",
        linkTexto: link?.text.trim() ?? "",
      };
      ultimasEncontradas = true;
      actual = null;
      continue;
    }

    if (isNoticiaBlock(block)) {
      const seccion: SeccionNoticias = actual ?? abrirSeccion(null);
      actual = seccion;
      seccion.noticias.push(
        parseNoticiaBlock(block, `noticia-${secciones.length}-${seccion.noticias.length + 1}`)
      );
      continue;
    }

    if (esTituloDeSeccion(block)) {
      actual = abrirSeccion(block.text.trim());
      continue;
    }

    if (block.text.trim()) {
      warnings.push({
        mensaje: "Se ignoró un párrafo que no se pudo clasificar entre las noticias.",
        contexto: block.text,
      });
    }
  }

  if (!ultimasEncontradas) {
    warnings.push({
      mensaje:
        'No se encontró la línea "Últimas Actualizaciones". Las noticias se agruparon según los títulos de sección del documento.',
    });
  }

  /* --- Opción por la Vejez --- */
  let libroRecomendado: LibroRecomendado = {
    seccionTitulo: "Opción por la Vejez",
    autor: "",
    linkDescarga: "",
    textoLink: "",
  };

  if (peek() && esMarcadorLibro(peek())) {
    const libroTituloBlock = next();
    const lineas: string[] = [];
    let libroLinkRun: Run | null = null;

    while (peek() && !libroLinkRun) {
      const block = peek();
      const soleLink = isSoleLinkBlock(block);
      if (soleLink) {
        libroLinkRun = soleLink;
        next();
        break;
      }
      if (isNoticiaBlock(block) || esMarcadorNota(block)) break;
      lineas.push(next().text);
    }

    libroRecomendado = {
      seccionTitulo: libroTituloBlock.text,
      subtitulo: lineas.length > 1 ? lineas[0] : undefined,
      autor: lineas.length > 0 ? lineas[lineas.length - 1] : "",
      linkDescarga: libroLinkRun?.href ?? "",
      textoLink: libroLinkRun?.text.trim() ?? "",
    };
  } else {
    warnings.push({
      mensaje: 'No se encontró la sección "Opción por la Vejez".',
      contexto: peek()?.text,
    });
  }

  /* --- Nota de la Editora --- */
  let notaEditora: NotaEditora = { texto: "", emailCoordinadora: "", corresponsales: [] };
  if (peek() && esMarcadorNota(peek())) {
    notaEditora = parseNotaEditora(next(), warnings);
  } else {
    warnings.push({ mensaje: 'No se encontró el bloque "Nota de la Editora".' });
  }

  /* --- Footer: se busca por contenido en lo que queda --- */
  const footer = parseFooter(blocks.slice(i), warnings);

  /* El .docx nunca trae estos textos/URLs (chrome fijo de la plantilla). */
  const chrome: PlantillaChrome = {
    eyebrowNotaEditora: "NOTA DE LA EDITORA",
    tituloFooterRLG: "RLG",
    colorTitulosFooter: "rgba(255,255,255,0.5)",
    logoUrl: "https://www.gerontologia.org/wp-content/uploads/2025/12/cropped-logo_gerontologia.png",
    imagenLibroUrl: "https://www.gerontologia.org/wp-content/uploads/2022/04/Opcion-por-la-vejez.jpg",
  };

  const newsletter: Newsletter = {
    encabezado,
    editorial,
    secciones,
    ultimasActualizaciones,
    libroRecomendado,
    notaEditora,
    footer,
    chrome,
  };

  return { newsletter, warnings };
}

/* ------------------------------------------------------------------ */
/* Emails                                                              */
/*                                                                      */
/* Si el texto visible del link es un email, vale ese (es lo que la    */
/* editora ve en el documento); el href solo se usa si el texto no es  */
/* un email. Si difieren, se deja un warning para que lo revise.       */
/* ------------------------------------------------------------------ */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function emailDesdeHref(href: string | undefined): string {
  if (!href) return "";
  if (href.startsWith("mailto:")) return href.replace("mailto:", "").split("?")[0].trim();
  const toParam = href.match(/[?&]To=([^&]+)/i);
  return toParam ? decodeURIComponent(toParam[1]).trim() : "";
}

function emailDeLink(run: Run, warnings: ParseWarning[]): string {
  const visible = run.text.trim();
  const delHref = emailDesdeHref(run.href);

  if (EMAIL_REGEX.test(visible)) {
    if (delHref && delHref.toLowerCase() !== visible.toLowerCase()) {
      warnings.push({
        mensaje: `Un link de email muestra ${visible} pero apunta a ${delHref}. Se usó el que se ve en el documento (${visible}).`,
      });
    }
    return visible;
  }
  return delHref || visible;
}

/* ------------------------------------------------------------------ */
/* Nota de la Editora: texto de intro + lista de corresponsales        */
/* ------------------------------------------------------------------ */

function parseNotaEditora(block: Block, warnings: ParseWarning[]): NotaEditora {
  const linkRuns = block.runs
    .map((r, idx) => ({ run: r, idx }))
    .filter(({ run }) => run.type === "link");

  // El texto de intro es SOLO lo que aparece antes del primer link (el mailto
  // de la coordinadora). Tomar todos los runs no-link arrastraría los
  // conectores sueltos entre cada corresponsal ("en Argentina:", etc.).
  const primerLinkIndex = block.runs.findIndex((r) => r.type === "link");
  const runsIntro = primerLinkIndex === -1 ? block.runs : block.runs.slice(0, primerLinkIndex);
  const texto = runsIntro
    .map((r) => r.text)
    .join("")
    .replace(/^\s*nota de la editora\s*:?\s*/i, "") // ya se muestra como título de sección
    .replace(/\s+/g, " ")
    .trim();

  if (linkRuns.length === 0) {
    return { texto, emailCoordinadora: "", corresponsales: [] };
  }

  const emailCoordinadora = emailDeLink(linkRuns[0].run, warnings);
  const corresponsales: Corresponsal[] = [];

  linkRuns.slice(1).forEach(({ run, idx }, order) => {
    const precedingText = block.runs[idx - 1];
    const email = emailDeLink(run, warnings);
    const match =
      precedingText?.type === "text"
        ? precedingText.text.match(/\ben\s+([^:;]+?)\s*:\s*([^:;]+?)\s*[:\-–]?\s*$/i)
        : null;

    if (match) {
      corresponsales.push({
        id: `corresponsal-${order + 1}`,
        pais: match[1].trim(),
        nombre: match[2].trim(),
        email,
      });
    } else {
      warnings.push({
        mensaje: "No se pudo determinar país/nombre de un corresponsal automáticamente.",
        contexto: email,
      });
      corresponsales.push({
        id: `corresponsal-${order + 1}`,
        pais: "",
        nombre: run.text.trim(),
        email,
      });
    }
  });

  return { texto, emailCoordinadora, corresponsales };
}

/* ------------------------------------------------------------------ */
/* Footer: cada pieza se busca por su contenido, sin depender del orden */
/* ------------------------------------------------------------------ */

function parseFooter(blocks: Block[], warnings: ParseWarning[]): Footer {
  const sitioLink =
    blocks
      .map((b) => isSoleLinkBlock(b))
      .find((link) => link !== null && /^https?:/i.test(link.href ?? "")) ?? null;
  if (!sitioLink) {
    warnings.push({ mensaje: "No se encontró el link del sitio web en el footer." });
  }

  const responsableBlock = blocks.find((b) =>
    startsWithNormalized(firstTextRun(b) || b.text, "editora responsable")
  );
  if (!responsableBlock) {
    warnings.push({ mensaje: 'No se encontró la línea "Editora responsable" en el footer.' });
  }
  const responsableLink = responsableBlock?.runs.find((r) => r.type === "link");
  const cargoMatch = responsableBlock?.text.match(/,\s*([^,]+)$/);

  const suscripcionBlock = blocks.find((b) => startsWithNormalized(b.text, "usted ha recibido"));
  if (!suscripcionBlock) {
    warnings.push({ mensaje: "No se encontró el mensaje de gestión de suscripción en el footer." });
  }
  const bajaLink = suscripcionBlock?.runs.find((r) => r.type === "link");

  return {
    sitioWeb: sitioLink?.text.trim() ?? "",
    editoraResponsableNombre: responsableLink?.text.trim() ?? "",
    editoraResponsableEmail: responsableLink?.href?.replace("mailto:", "").trim() ?? "",
    editoraResponsableCargo: cargoMatch?.[1]?.trim() ?? "",
    mensajeSuscripcion: suscripcionBlock?.text.replace(bajaLink?.text ?? "", "").trim() ?? "",
    linkBajaSuscripcion: bajaLink?.href ?? "",
  };
}
