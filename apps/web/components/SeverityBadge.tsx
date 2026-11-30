import type { Finding } from "@vibeguard/core";
import { SEVERITY_ICON, SEVERITY_LABEL } from "../lib/present";

/** Warna tidak pernah sendirian: selalu ikon + teks (DESIGN.md §7). */
export function SeverityBadge({ severity }: { severity: Finding["severity"] }) {
  return (
    <span className={`badge sev-${severity}`}>
      <span aria-hidden="true">{SEVERITY_ICON[severity]}</span>
      {SEVERITY_LABEL[severity]}
    </span>
  );
}
