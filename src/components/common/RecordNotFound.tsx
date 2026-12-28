import React from "react";
import { ArrowLeft02Icon } from "../icons";

interface RecordNotFoundProps {
  /** What the URL names, spelled as the screen spells it: "Order", "Client", "Recipe". */
  kind: string;
  id: string;
  onBack: () => void;
}

/** Panel for a record URL whose id is absent from this device's array (no store, so reload reseeds from
 *  src/data/initial*.ts); naming the id beats a blank content area. */
export default function RecordNotFound({ kind, id, onBack }: RecordNotFoundProps) {
  return (
    <div className="max-w-6xl mx-auto animate-fadeIn pb-10 w-full">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 mb-4 text-sm font-semibold text-espresso/70 hover:text-espresso transition-colors"
      >
        <ArrowLeft02Icon className="w-4 h-4" />
        Back to list
      </button>

      <section className="bg-white border border-gray-200 rounded-lg shadow-sm p-6 md:p-8">
        <h2 className="text-3xl font-bold text-ink">
          {kind} {id} not found
        </h2>
      </section>
    </div>
  );
}
