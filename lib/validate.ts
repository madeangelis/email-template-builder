import type { Newsletter, ParseWarning } from "@/types/newsletter";

/**
 * Validaciones no bloqueantes sobre el boletín ya cargado. Son funciones
 * puras y se recalculan en vivo en el Editor: cuando el usuario corrige
 * algo, el aviso desaparece solo. Avisan, nunca corrigen por su cuenta.
 */

const DOMINIO_ESPERADO = "gerontologia.org";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Distancia de Levenshtein, suficiente para detectar typos de 1-2 letras en un dominio. */
function distancia(a: string, b: string): number {
  const fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let anterior = fila[0];
    fila[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temporal = fila[j];
      fila[j] = Math.min(
        fila[j] + 1,
        fila[j - 1] + 1,
        anterior + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      anterior = temporal;
    }
  }
  return fila[b.length];
}

function revisarEmail(etiqueta: string, email: string | undefined, avisos: ParseWarning[]): void {
  const valor = (email ?? "").trim();
  if (!valor) return;

  if (!EMAIL_REGEX.test(valor)) {
    avisos.push({ mensaje: `${etiqueta}: "${valor}" no parece un email válido.` });
    return;
  }

  const dominio = valor.split("@")[1].toLowerCase();
  const d = distancia(dominio, DOMINIO_ESPERADO);
  if (d > 0 && d <= 2) {
    avisos.push({
      mensaje: `${etiqueta}: el dominio de "${valor}" se parece a ${DOMINIO_ESPERADO} pero no es igual. ¿Typo?`,
    });
  }
}

export function validateNewsletter(newsletter: Newsletter): ParseWarning[] {
  const avisos: ParseWarning[] = [];

  revisarEmail("Firma de la editorial", newsletter.editorial.firmaEmail, avisos);
  revisarEmail("Nota de la editora (coordinadora)", newsletter.notaEditora.emailCoordinadora, avisos);
  revisarEmail("Footer (editora responsable)", newsletter.footer.editoraResponsableEmail, avisos);
  newsletter.notaEditora.corresponsales.forEach((c) => {
    revisarEmail(`Corresponsal ${c.pais || c.nombre}`, c.email, avisos);
  });

  newsletter.secciones.forEach((seccion) => {
    if (seccion.estilo !== "regionales") return;
    seccion.noticias.forEach((n) => {
      if (n.titulo.trim() && !(n.pais ?? "").trim()) {
        avisos.push({
          mensaje: `Sección "${seccion.titulo}": la noticia no tiene país.`,
          contexto: n.titulo,
        });
      }
    });
  });

  return avisos;
}
