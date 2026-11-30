// Salin LICENSE & NOTICE dari root repo ke paket sebelum dipublikasikan (Apache-2.0 §4).
import { copyFileSync } from "node:fs";
for (const f of ["LICENSE", "NOTICE"]) copyFileSync(new URL(`../../../${f}`, import.meta.url), new URL(`../${f}`, import.meta.url));
console.log("✔ LICENSE & NOTICE disalin");
