import type { EntityType } from "../../src/shared/entity-type.ts";
import { type DrawnDocument, Sheet } from "./sheet.ts";
import type { Person } from "./values.ts";

/** One page: labels to the left of their values, and a table of amounts. */
export function drawPayslip(person: Person): Promise<DrawnDocument> {
  const sheet = new Sheet();
  sheet.page();
  sheet.text("RECIBO DE SALARIO", [50, 60], 14);
  sheet.text("Periodo: 01/11/2026 a 30/11/2026", [50, 85]);

  const rows: [label: string, text: string, type?: EntityType][] = [
    ["Empresa", person.employer],
    ["CIF", person.employerCif, "CIF"],
    ["Trabajador/a", person.name],
    ["NIF", person.nif, "NIF"],
    ["Nº afiliación", person.naf, "NAF"],
    ["Fecha de nacimiento", person.birthDate, "DATE_OF_BIRTH"],
    ["Código postal", person.postcode, "POSTCODE"],
    ["Teléfono", person.phone, "PHONE"],
    ["Correo electrónico", person.email, "EMAIL"],
  ];
  const rowTop = (i: number) => 115 + i * 18;
  // All the labels first and the values later: the order in the file is not the reading order.
  rows.forEach(([label], i) => {
    sheet.text(label, [50, rowTop(i)]);
  });
  rows.forEach(([label, text, type], i) => {
    if (type) sheet.value(type, label, text, [220, rowTop(i)]);
    else sheet.text(text, [220, rowTop(i)]);
  });

  const amounts = [
    ["Concepto", "Devengos", "Deducciones"],
    ["Salario base", "2.100,00", ""],
    ["Plus de transporte", "245,67", ""],
    ["Contingencias comunes", "", "110,25"],
    ["Retención IRPF 15,00 %", "", "351,85"],
    ["Total", "2.345,67", "462,10"],
    ["Líquido a percibir", "", "1.883,57 €"],
  ];
  amounts.forEach((cells, i) => {
    cells.forEach((text, column) => {
      sheet.text(text, [[50, 280, 420][column] ?? 50, 310 + i * 18]);
    });
  });

  sheet.text("Ingreso en cuenta", [50, 460]);
  sheet.value("IBAN", "Ingreso en cuenta", person.iban, [220, 460]);
  return sheet.finish();
}
