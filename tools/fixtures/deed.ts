import { type DrawnDocument, type InlineValue, Sheet } from "./sheet.ts";
import type { Person } from "./values.ts";

type Line = (string | InlineValue)[];

/** Two pages: a notarial deed of sale of a flat, the person buys it from a second invented one. */
export function drawDeed(
  buyer: Person,
  seller: Pick<Person, "name" | "nif">,
): Promise<DrawnDocument> {
  const sheet = new Sheet();
  const nif = (text: string): InlineValue => ({ type: "NIF", label: "NIF", text });
  const paragraph = (lines: readonly Line[], top: number) => {
    lines.forEach((parts, i) => {
      if (parts.length > 0) sheet.line(parts, [50, top + i * 16]);
    });
  };

  sheet.page();
  sheet.text("ESCRITURA DE COMPRAVENTA", [50, 60], 14);
  sheet.text("NÚMERO MIL DOSCIENTOS TREINTA Y CUATRO", [50, 82]);
  paragraph(
    [
      ["En Madrid, a quince de octubre de dos mil veintiséis."],
      ["Ante mí, Don Ficticio Fedatario Ejemplar, Notario del Ilustre Colegio de Madrid,"],
      ["con residencia en esta capital,"],
      [],
      ["COMPARECEN"],
      [
        `De una parte, como vendedor, Don ${seller.name}, mayor de edad, con NIF `,
        nif(seller.nif),
        ".",
      ],
      [
        `De otra parte, como compradora, Doña ${buyer.name}, mayor de edad, con NIF `,
        nif(buyer.nif),
        ".",
      ],
      [],
      [
        "Intervienen en su propio nombre y derecho. Tienen, a mi juicio, la capacidad legal necesaria",
      ],
      ["para otorgar esta escritura de compraventa, y a tal fin"],
    ],
    115,
  );

  sheet.page();
  paragraph(
    [
      ["EXPONEN"],
      [
        "I. Que el vendedor es dueño de la siguiente finca: vivienda en la Calle Ficticia número 12,",
      ],
      ["piso tercero, puerta B, de Madrid, con una superficie construida de 84 metros cuadrados."],
      [
        "Código postal ",
        { type: "POSTCODE", label: "Código postal", text: buyer.postcode },
        ". Libre de cargas y arrendatarios.",
      ],
      [],
      ["OTORGAN"],
      [
        "Primero. El vendedor vende a la compradora, que compra, la finca descrita, como cuerpo cierto.",
      ],
      [
        "Segundo. El precio es de 240.000,00 euros, que el vendedor declara recibidos antes de este acto.",
      ],
      ["Tercero. Los gastos se pagan según la ley, y el impuesto lo paga la compradora."],
      [],
      ["Así lo dicen y otorgan. Leída esta escritura, la aprueban y firman conmigo, el Notario."],
      ["De todo lo cual, y de lo contenido en este instrumento público, yo, el Notario, doy fe."],
      ["Doy fe."],
    ],
    60,
  );
  return sheet.finish();
}
