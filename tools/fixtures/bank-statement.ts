import { type DrawnDocument, Sheet } from "./sheet.ts";
import type { Person } from "./values.ts";

/** One page: a month of the person's account, with the payslip and a bill among the movements. */
export function drawBankStatement(person: Person): Promise<DrawnDocument> {
  const sheet = new Sheet();
  sheet.page();
  sheet.text("Banco Ficticio, S.A.", [50, 50]);
  sheet.text("EXTRACTO DE CUENTA", [50, 70], 14);
  sheet.text("Periodo: 01/11/2026 a 30/11/2026", [50, 95]);

  sheet.text("Titular", [50, 120]);
  sheet.text(person.name, [160, 120]);
  sheet.text("NIF", [50, 138]);
  sheet.value("NIF", "NIF", person.nif, [160, 138]);
  sheet.text("IBAN", [50, 156]);
  sheet.value("IBAN", "IBAN", person.iban, [160, 156]);

  const movements = [
    ["Fecha", "Concepto", "Importe", "Saldo"],
    ["", "Saldo anterior", "", "3.120,40"],
    ["03/11/2026", "Recibo Comercializadora Ficticia de Energía, S.A.", "-74,57", "3.045,83"],
    ["07/11/2026", "Compra con tarjeta en supermercado", "-64,32", "2.981,51"],
    ["12/11/2026", "Transferencia de Ficticio Pruebas Ejemplar", "150,00", "3.131,51"],
    ["15/11/2026", "Cuota del seguro del hogar", "-23,10", "3.108,41"],
    ["28/11/2026", `Nómina ${person.employer}`, "1.883,57", "4.991,98"],
    ["30/11/2026", "Comisión de mantenimiento", "-3,00", "4.988,98"],
    ["", "Saldo final", "", "4.988,98"],
  ];
  movements.forEach((cells, i) => {
    cells.forEach((text, column) => {
      sheet.text(text, [[50, 120, 400, 480][column] ?? 50, 195 + i * 18]);
    });
  });
  return sheet.finish();
}
