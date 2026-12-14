import { type DrawnDocument, Sheet } from "./sheet.ts";
import { HOME, type Person } from "./values.ts";

/** One page: an electricity bill for the person's home, with its CUPS, period and consumption. */
export function drawUtilityBill(person: Person): Promise<DrawnDocument> {
  const sheet = new Sheet();
  sheet.page();
  sheet.text("Comercializadora Ficticia de Energía, S.A.", [50, 50]);
  sheet.text("FACTURA DE ELECTRICIDAD", [50, 70], 14);

  const rows: [label: string, text: string][] = [
    ["Nº de factura", "FE26-0001234"],
    ["Fecha de emisión", "02/11/2026"],
    ["Periodo de facturación", "01/10/2026 a 31/10/2026"],
    ["Titular", person.name],
    ["Dirección de suministro", HOME],
    ["Potencia contratada", "4,6 kW"],
    ["Consumo del periodo", "245 kWh"],
  ];
  rows.forEach(([label, text], i) => {
    sheet.text(label, [50, 100 + i * 18]);
    sheet.text(text, [200, 100 + i * 18]);
  });
  sheet.text("NIF", [50, 226]);
  sheet.value("NIF", "NIF", person.nif, [200, 226]);
  sheet.text("CUPS", [50, 244]);
  sheet.value("CUPS", "CUPS", person.cups, [200, 244]);

  const amounts = [
    ["Concepto", "Importe"],
    ["Término de potencia: 4,6 kW x 31 días", "18,62"],
    ["Término de energía: 245 kWh", "39,20"],
    ["Impuesto eléctrico", "2,97"],
    ["Alquiler de equipos de medida", "0,84"],
    ["IVA 21 %", "12,94"],
    ["Total a pagar", "74,57 €"],
  ];
  amounts.forEach((cells, i) => {
    cells.forEach((text, column) => {
      sheet.text(text, [[50, 420][column] ?? 50, 290 + i * 18]);
    });
  });

  sheet.text("Se cargará en la cuenta", [50, 430]);
  sheet.value("IBAN", "Se cargará en la cuenta", person.iban, [200, 430]);
  return sheet.finish();
}
