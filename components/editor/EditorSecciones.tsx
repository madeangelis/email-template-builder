"use client";

import { useNewsletter } from "@/lib/newsletterContext";
import EditorSeccion from "./EditorSeccion";

/**
 * Todas las secciones de noticias del boletín. La cantidad y el orden
 * dependen de cada edición (ej. "Especial 25N" + "Regionales"), así que
 * se pueden agregar, quitar, renombrar y reordenar.
 */
export default function EditorSecciones() {
  const { newsletter, addSeccion } = useNewsletter();
  const { secciones } = newsletter;

  return (
    <div className="space-y-4">
      {secciones.map((seccion, index) => (
        <EditorSeccion key={seccion.id} seccion={seccion} index={index} total={secciones.length} />
      ))}

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => addSeccion("destacadas")}
          className="rounded-md border border-dashed border-gray-300 py-2 text-sm font-medium text-gray-500 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700"
        >
          + Agregar sección destacada
        </button>
        <button
          type="button"
          onClick={() => addSeccion("regionales")}
          className="rounded-md border border-dashed border-gray-300 py-2 text-sm font-medium text-gray-500 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700"
        >
          + Agregar sección regional
        </button>
      </div>
    </div>
  );
}
