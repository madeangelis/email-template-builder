"use client";

import { useNewsletter } from "@/lib/newsletterContext";
import EditorSection from "./EditorSection";
import { FieldInput } from "./EditorField";

/**
 * Textos y assets fijos de la plantilla que el .docx nunca trae.
 * Los títulos de las secciones de noticias se editan en cada sección.
 */
export default function EditorChrome() {
  const { newsletter, updateChrome } = useNewsletter();
  const { chrome } = newsletter;

  return (
    <EditorSection
      titulo="Textos y assets de la plantilla"
      descripcion="Rótulos, colores y URLs de imágenes — no vienen del .docx"
      defaultAbierto={false}
    >
      <div className="space-y-3">
        <FieldInput
          label="Rótulo — Nota de la Editora"
          value={chrome.eyebrowNotaEditora}
          onChange={(eyebrowNotaEditora) => updateChrome({ eyebrowNotaEditora })}
        />

        <div className="grid grid-cols-2 gap-3">
          <FieldInput
            label="Título — columna del footer"
            value={chrome.tituloFooterRLG}
            onChange={(tituloFooterRLG) => updateChrome({ tituloFooterRLG })}
          />
          <FieldInput
            label="Color de los títulos del footer"
            value={chrome.colorTitulosFooter}
            onChange={(colorTitulosFooter) => updateChrome({ colorTitulosFooter })}
            placeholder="rgba(255,255,255,0.5)"
            hint="Hex (#e6e6e6) o rgba. Aplica a RLG, Contacto y Corresponsales"
          />
        </div>

        <div className="border-t border-gray-100 pt-3">
          <FieldInput
            label="URL del logo"
            value={chrome.logoUrl}
            onChange={(logoUrl) => updateChrome({ logoUrl })}
            placeholder="https://..."
          />
        </div>
        <FieldInput
          label="URL de la imagen del libro recomendado"
          value={chrome.imagenLibroUrl}
          onChange={(imagenLibroUrl) => updateChrome({ imagenLibroUrl })}
          placeholder="https://..."
        />
      </div>
    </EditorSection>
  );
}
