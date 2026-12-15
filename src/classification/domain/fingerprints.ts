// The fingerprints of spec CLS: phrases that name a class, written as they are matched (no
// accents, lower case, one space between words). Any change here raises FINGERPRINTS_VERSION.

export type DocumentClass =
  | "tax_return"
  | "payslip"
  | "contract"
  | "deed"
  | "bank_statement"
  | "utility_bill"
  | "other";

/** The classes a fingerprint can name: every one but `other`, which nothing names. */
export type NamedClass = Exclude<DocumentClass, "other">;

export const FINGERPRINTS_VERSION = 1;

export const FINGERPRINTS: Readonly<Record<NamedClass, readonly string[]>> = {
  tax_return: [
    "declaracion de la renta",
    "impuesto sobre la renta de las personas fisicas",
    "modelo 100",
    "rendimientos del trabajo",
    "resultado a devolver",
    "resultado a ingresar",
    "cuota diferencial",
    "base liquidable",
  ],
  payslip: [
    "recibo de salario",
    "recibo individual justificativo del pago de salarios",
    "liquido a percibir",
    "total devengado",
    "salario base",
    "contingencias comunes",
    "periodo de liquidacion",
  ],
  contract: [
    "contrato de trabajo",
    "contrato de arrendamiento",
    "reunidos",
    "clausulas",
    "periodo de prueba",
    "en prueba de conformidad",
  ],
  deed: ["escritura de", "ante mi", "notario", "comparecen", "otorgan", "doy fe"],
  bank_statement: [
    "extracto de cuenta",
    "extracto bancario",
    "saldo anterior",
    "saldo final",
    "fecha valor",
  ],
  utility_bill: [
    "factura de electricidad",
    "factura de gas",
    "factura de agua",
    "cups",
    "potencia contratada",
    "termino de energia",
    "termino de potencia",
    "periodo de facturacion",
  ],
};
