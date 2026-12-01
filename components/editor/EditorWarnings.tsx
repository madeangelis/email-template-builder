"use client";

import { useMemo, useState } from "react";
import { useNewsletter } from "@/lib/newsletterContext";
import { validateNewsletter } from "@/lib/validate";
import type { ParseWarning } from "@/types/newsletter";

function ListaAvisos({ avisos }: { avisos: ParseWarning[] }) {
  return (
    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-amber-700">
      {avisos.map((w, i) => (
        <li key={i}>
          {w.mensaje}
          {w.contexto && (
            <span className="text-amber-500">
              {" "}
              — “{w.contexto.slice(0, 60)}
              {w.contexto.length > 60 ? "…" : ""}”
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * Dos tipos de avisos, ambos no bloqueantes:
 *  - Al leer el documento (parser): fijos, se pueden descartar.
 *  - A revisar (validador): se recalculan en vivo y desaparecen solos
 *    cuando se corrige el dato (ej. un email con typo en el dominio).
 */
export default function EditorWarnings() {
  const { newsletter, warnings } = useNewsletter();
  const [lecturaDescartada, setLecturaDescartada] = useState(false);

  const aRevisar = useMemo(() => validateNewsletter(newsletter), [newsletter]);
  const deLectura = lecturaDescartada ? [] : warnings;

  if (deLectura.length === 0 && aRevisar.length === 0) return null;

  return (
    <div className="space-y-3 rounded-md border border-amber-200 bg-amber-50 p-3">
      {aRevisar.length > 0 && (
        <div>
          <p className="text-sm font-medium text-amber-800">
            {aRevisar.length === 1 ? "1 dato para revisar" : `${aRevisar.length} datos para revisar`}
          </p>
          <ListaAvisos avisos={aRevisar} />
        </div>
      )}

      {deLectura.length > 0 && (
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-amber-800">
              {deLectura.length === 1
                ? "Se encontró 1 detalle al leer el documento"
                : `Se encontraron ${deLectura.length} detalles al leer el documento`}
            </p>
            <ListaAvisos avisos={deLectura} />
          </div>
          <button
            type="button"
            onClick={() => setLecturaDescartada(true)}
            className="flex-shrink-0 text-xs text-amber-500 hover:text-amber-700"
          >
            Descartar
          </button>
        </div>
      )}
    </div>
  );
}
