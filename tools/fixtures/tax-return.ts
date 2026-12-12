import type { EntityType } from "../../src/shared/entity-type.ts";
import { type DrawnDocument, Sheet } from "./sheet.ts";
import type { Person } from "./values.ts";

/** Two pages, like a Modelo 100: labels above, numbered boxes and text in the margin. */
export function drawTaxReturn(person: Person): Promise<DrawnDocument> {
  const sheet = new Sheet();
  const marginNif = () => sheet.marginValue("NIF", "Declarante", person.nif, [35, 560]);
  const above = (
    label: string,
    text: string,
    [x, y]: readonly [number, number],
    type?: EntityType,
  ) => {
    sheet.label(label, [x, y]);
    if (type) sheet.value(type, label, text, [x, y + 11]);
    else sheet.text(text, [x, y + 11]);
  };

  sheet.page();
  sheet.text("DECLARACIÓN DE LA RENTA 2025", [60, 60], 14);
  sheet.label("NIF", [60, 100]);
  sheet.boxedValue("NIF", "NIF", person.nif, [60, 114]);
  above("Apellidos y nombre", person.name, [260, 103]);
  above("Fecha de nacimiento", person.birthDate, [60, 150], "DATE_OF_BIRTH");
  above("Código postal", person.postcode, [180, 150], "POSTCODE");
  above("Provincia", person.province, [300, 150]);
  above("Teléfono", person.phone, [420, 150], "PHONE");
  above("NIE anterior", person.nie, [60, 195], "NIE");
  above("CUPS de la vivienda", person.cups, [180, 195], "CUPS");
  above("Correo electrónico", person.email, [380, 195], "EMAIL");
  marginNif();

  sheet.page();
  sheet.text("RENDIMIENTOS DEL TRABAJO", [60, 60], 14);
  above("Pagador", person.employer, [60, 90]);
  above("NIF del pagador", person.employerCif, [300, 90], "CIF");
  const boxes = [
    ["Retribuciones dinerarias", "0003", "28.148,04"],
    ["Cotizaciones a la Seguridad Social", "0013", "1.323,00"],
    ["Rendimiento neto", "0022", "26.825,04"],
    ["Retenciones por rendimientos del trabajo", "0596", "4.222,20"],
    ["Resultado a devolver", "0695", "-312,45"],
  ];
  boxes.forEach((cells, i) => {
    cells.forEach((text, column) => {
      sheet.text(text, [[60, 360, 440][column] ?? 60, 140 + i * 18]);
    });
  });
  above("Cuenta para la devolución (IBAN)", person.iban, [60, 260], "IBAN");
  above("Número de cuenta", person.ccc, [60, 300], "IBAN");
  marginNif();
  return sheet.finish();
}
