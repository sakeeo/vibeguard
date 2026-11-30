import { Ajv2020, type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";
import addFormatsModule from "ajv-formats";
import findingSchema from "../../schema/finding.schema.json" with { type: "json" };
import scanResultSchema from "../../schema/scan-result.schema.json" with { type: "json" };
import type { Finding, ScanResult } from "./types.gen.js";

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

// ajv-formats diekspor sebagai CJS default; di ESM bisa muncul sebagai { default }.
const addFormats = ((addFormatsModule as unknown as { default?: unknown }).default ??
  addFormatsModule) as unknown as (ajv: Ajv2020) => Ajv2020;

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);
ajv.addSchema(findingSchema);

const findingValidator = ajv.compile<Finding>(findingSchema);
const scanResultValidator = ajv.compile<ScanResult>(scanResultSchema);

function formatError(e: ErrorObject): string {
  const path = e.instancePath || "/";
  if (e.keyword === "additionalProperties") {
    return `${path}: properti tidak dikenal "${String(e.params["additionalProperty"])}"`;
  }
  return `${path}: ${e.message ?? e.keyword}`;
}

function run<T>(validator: ValidateFunction<T>, input: unknown): ValidationResult<T> {
  if (validator(input)) return { ok: true, value: input };
  return { ok: false, errors: (validator.errors ?? []).map(formatError) };
}

export const validateFinding = (input: unknown): ValidationResult<Finding> =>
  run(findingValidator, input);

export const validateScanResult = (input: unknown): ValidationResult<ScanResult> =>
  run(scanResultValidator, input);
