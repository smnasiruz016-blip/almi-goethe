import { findPurposeBySlug } from "@/lib/goethe/seo/levels";

/** The official source of the medical-licence level, shown under the list of goals. */
export function MedicalLevelSource() {
  const p = findPurposeBySlug("medical-approbation");
  if (!p) return null;
  return (
    <p className="mt-3 text-xs text-almi-text-muted">
      {p.name}: {p.detail}{" "}
      <a href={p.authorityUrl} target="_blank" rel="noopener noreferrer" className="underline">Source: Regierungspräsidium, Baden-Württemberg</a>
    </p>
  );
}
