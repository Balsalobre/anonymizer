import { type DrawnDocument, type InlineValue, Sheet } from "./sheet.ts";
import { HOME, type Person } from "./values.ts";

/** One page: an employment contract in clauses, between the employer of the payslip and the person. */
export function drawContract(person: Person): Promise<DrawnDocument> {
  const sheet = new Sheet();
  const cif: InlineValue = { type: "CIF", label: "CIF", text: person.employerCif };
  const nif: InlineValue = { type: "NIF", label: "NIF", text: person.nif };
  const lines: (string | InlineValue)[][] = [
    ["En Madrid, a 1 de septiembre de 2026."],
    [],
    ["REUNIDOS"],
    [`De una parte, ${person.employer}, con CIF `, cif, ", en adelante la empresa."],
    [`De otra parte, ${person.name}, con NIF `, nif, ","],
    [`con domicilio en ${HOME}, en adelante la persona trabajadora.`],
    ["Ambas partes se reconocen capacidad para firmar este contrato, y acuerdan las siguientes"],
    [],
    ["CLÁUSULAS"],
    ["Primera. La persona trabajadora prestará sus servicios como técnica administrativa."],
    ["Segunda. El contrato es por tiempo indefinido, con un periodo de prueba de dos meses."],
    ["Tercera. La jornada será de 40 horas semanales, de lunes a viernes."],
    ["Cuarta. La retribución bruta anual será de 28.148,04 euros en catorce pagas, que se"],
    ["abonarán mediante nómina mensual por transferencia bancaria."],
    ["Quinta. Se aplica el convenio colectivo de oficinas y despachos."],
    [],
    ["Y en prueba de conformidad, firman este contrato por duplicado en el lugar y la fecha"],
    ["indicados."],
  ];

  sheet.page();
  sheet.text("CONTRATO DE TRABAJO", [50, 60], 14);
  lines.forEach((parts, i) => {
    if (parts.length > 0) sheet.line(parts, [50, 95 + i * 16]);
  });
  sheet.text("La empresa", [80, 420]);
  sheet.text("La persona trabajadora", [360, 420]);
  return sheet.finish();
}
