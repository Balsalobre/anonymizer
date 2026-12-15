import { type DrawnDocument, Sheet } from "./sheet.ts";
import type { Person } from "./values.ts";

/** Words on the dense payslip that look like names and are none (spec FIX-12). */
export const DENSE_PAYSLIP_DECOYS = [
  "FULLSTACK DEVELOPER",
  "TECNICO SUPERIOR",
  "Centro de trabajo",
  "Aportación del trabajador",
  "Aportación de la empresa",
] as const;

const [JOB, CATEGORY] = DENSE_PAYSLIP_DECOYS;

/**
 * One page, as payroll software prints a payslip: several labels and values in each row, the NAF as
 * the province and ten digits on the line below its label, the employer's contribution account, the
 * town joined to its postcode, and column headings that hold the words `trabajador` and `empresa`.
 */
export function drawDensePayslip(person: Person): Promise<DrawnDocument> {
  const sheet = new Sheet();
  sheet.page();
  sheet.text("RECIBO INDIVIDUAL JUSTIFICATIVO DEL PAGO DE SALARIOS", [50, 60], 12);

  const row = (i: number) => 90 + i * 16;
  const [left, leftValue, right, rightValue] = [50, 190, 330, 420];
  const naf = person.naf.replace(/^(\d{2})\/(\d{8})\/(\d{2})$/, "$1 $2$3");
  const account = person.contributionAccount.replace(/^(\d{2})(\d{9})$/, "$1 $2");

  sheet.text("Empresa", [left, row(0)]);
  sheet.text(person.employer, [leftValue, row(0)]);
  sheet.text("Trabajador/a", [right, row(0)]);
  sheet.text(person.name.toUpperCase(), [rightValue, row(0)]);

  sheet.text("NIF/CIF", [left, row(1)]);
  sheet.value("CIF", "CIF", person.employerCif, [leftValue, row(1)]);
  sheet.text("NIF:", [right, row(1)]);
  sheet.value("NIF", "NIF", person.nif, [rightValue, row(1)]);

  sheet.text("Domicilio", [left, row(2)]);
  sheet.text("CALLE FICTICIA 12, 3º B", [leftValue, row(2)]);
  sheet.text("Nº afiliación a la Seg. Social", [right, row(2)]);
  sheet.value("NAF", "Nº afiliación a la Seg. Social", naf, [right, row(3)]);

  sheet.text("Población", [left, row(4)]);
  sheet.text(`${person.postcode}-${person.province.toUpperCase()}`, [leftValue, row(4)]);
  sheet.text("Categoría", [right, row(4)]);
  sheet.text(CATEGORY, [rightValue, row(4)]);

  sheet.text("Código cuenta cotización", [left, row(5)]);
  sheet.value("CONTRIBUTION_ACCOUNT", "Código cuenta cotización", account, [leftValue, row(5)]);
  sheet.text("Puesto trabajo", [right, row(5)]);
  sheet.text(JOB, [rightValue, row(5)]);

  sheet.text("Centro de trabajo", [left, row(6)]);
  sheet.text("1", [leftValue, row(6)]);
  sheet.text("Periodo de liquidación   del 01/11/2026 al 30/11/2026", [right, row(6)]);

  const amounts = [
    ["100-SALARIO BASE", "1,00", "2.100,00", "2.100,00"],
    ["103-PLUS CONVENIO", "1,00", "245,67", "245,67"],
    ["Total devengado", "", "", "2.345,67"],
  ];
  amounts.forEach((cells, i) => {
    cells.forEach((text, column) => {
      sheet.text(text, [[50, 250, 330, 450][column] ?? 50, 220 + i * 16]);
    });
  });

  // The headings of the contribution table: two columns, one above the other.
  const headings = [["Remun. total", "2.345,67", "Grupo", "Importe", "Aportación del trabajador"]];
  headings.forEach((cells) => {
    cells.forEach((text, column) => {
      sheet.text(text, [[50, 130, 200, 250, 330][column] ?? 50, 290]);
    });
  });
  sheet.text("Aportación de la empresa", [50, 306]);
  sheet.text("Contingencias comunes   4,70 %   110,25   23,60 %   553,58", [50, 322]);
  return sheet.finish();
}
