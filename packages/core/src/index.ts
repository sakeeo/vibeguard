export const CORE_VERSION = "0.1.0";
export type { Finding, ScanResult } from "./schema/types.gen.js";
export { validateFinding, validateScanResult, type ValidationResult } from "./schema/validate.js";
export type Severity = import("./schema/types.gen.js").Finding["severity"];
