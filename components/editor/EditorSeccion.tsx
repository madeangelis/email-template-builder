"use client";

import type { EstiloSeccion, SeccionNoticias } from "@/types/newsletter";
import { useNewsletter } from "@/lib/newsletterContext";
import EditorSection from "./EditorSection";
import EditorNoticiaItem from "./EditorNoticiaItem";
import { FieldInput, FieldSelect } from "./EditorField";

const ESTILOS: { value: EstiloSeccion; label: string }[] = [
  { value: "destacadas", label: "Destacadas — noticias agrupadas bajo un título" },
  { value: "regionales", label: "Regionales — una tarjeta por noticia, con país" },
];

interface EditorSeccionProps {
  seccion: SeccionNoticias;
  index: number;
  total: number;
}

/**
 * Una sección de noticias del boletín (ej. "Internacionales", "Especial 25N",
 * "Regionales"): su título, rótulo y estilo, más la lista de noticias.
 */
export default function EditorSeccion({ seccion, index, total }: EditorSeccionProps) {
  const {
    updateSeccion,
    removeSeccion,
    reorderSecciones,
    updateNoticia,
    addNoticia,
    removeNoticia,
    reorderNoticias,
  } = useNewsletter();

  const handleEliminar = () => {
    const mensaje =
      seccion.noticias.length > 0
        ? `¿Eliminar la sección "${seccion.titulo || "sin título"}" y sus ${seccion.noticias.length} noticias?`
        : `¿Eliminar la sección "${seccion.titulo || "sin título"}"?`;
    if (window.confirm(mensaje)) removeSeccion(seccion.id);
  };

  return (
    <EditorSection
      titulo={seccion.titulo || "Sección sin título"}
      descripcion={seccion.estilo === "regionales" ? "Estilo regionales" : "Estilo destacadas"}
      contador={seccion.noticias.length}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-md bg-gray-50 px-3 py-2">
          <span className="text-xs font-semibold text-gray-500">
            Sección {index + 1} de {total}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => reorderSecciones(index, index - 1)}
              disabled={index === 0}
              title="Mover sección arriba"
              className="rounded px-2 py-1 text-sm text-gray-400 hover:bg-gray-200 hover:text-gray-700 disabled:opacity-30 disabled:hover:bg-transparent"
            >
              ↑
            </button>
            <button
              type="button"
              onClick={() => reorderSecciones(index, index + 1)}
              disabled={index === total - 1}
              title="Mover sección abajo"
              className="rounded px-2 py-1 text-sm text-gray-400 hover:bg-gray-200 hover:text-gray-700 disabled:opacity-30 disabled:hover:bg-transparent"
            >
              ↓
            </button>
            <button
              type="button"
              onClick={handleEliminar}
              title="Eliminar sección"
              className="rounded px-2 py-1 text-xs font-medium text-red-500 hover:bg-red-50 hover:text-red-700"
            >
              Eliminar sección
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <FieldInput
            label="Título de la sección"
            value={seccion.titulo}
            onChange={(titulo) => updateSeccion(seccion.id, { titulo })}
            placeholder="Especial 25N"
          />
          <FieldInput
            label="Rótulo chico (opcional)"
            value={seccion.eyebrow ?? ""}
            onChange={(eyebrow) => updateSeccion(seccion.id, { eyebrow })}
            placeholder="Últimas actualizaciones"
            hint="Aparece en mayúsculas sobre el título"
          />
        </div>

        <FieldSelect
          label="Estilo"
          value={seccion.estilo}
          onChange={(estilo) => updateSeccion(seccion.id, { estilo })}
          options={ESTILOS}
        />

        <div className="space-y-3 border-t border-gray-100 pt-3">
          {seccion.noticias.length === 0 && (
            <p className="text-sm text-gray-400">
              Esta sección no tiene noticias: no se mostrará en el mail.
            </p>
          )}

          {seccion.noticias.map((noticia, i) => (
            <EditorNoticiaItem
              key={noticia.id}
              noticia={noticia}
              index={i}
              total={seccion.noticias.length}
              estilo={seccion.estilo}
              onChange={(patch) => updateNoticia(seccion.id, noticia.id, patch)}
              onRemove={() => removeNoticia(seccion.id, noticia.id)}
              onMoveUp={() => reorderNoticias(seccion.id, i, i - 1)}
              onMoveDown={() => reorderNoticias(seccion.id, i, i + 1)}
            />
          ))}

          <button
            type="button"
            onClick={() => addNoticia(seccion.id)}
            className="w-full rounded-md border border-dashed border-gray-300 py-2 text-sm font-medium text-gray-500 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700"
          >
            + Agregar noticia
          </button>
        </div>
      </div>
    </EditorSection>
  );
}
