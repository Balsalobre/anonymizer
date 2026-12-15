import { describe, expect, test } from "bun:test";
import { classify } from "./classify.ts";

/** A document of one page per text. */
const pages = (...texts: string[]) => ({ pages: texts.map((text) => ({ text })) });

describe("classify (spec CLS)", () => {
  test("CLS-02 phrases on another page count", () => {
    const result = classify(
      pages(
        "DECLARACIÓN DE LA RENTA 2025\nNIF   Apellidos y nombre",
        "RENDIMIENTOS DEL TRABAJO\nResultado a devolver   0695   -312,45",
      ),
    );
    expect(result).toEqual({
      class: "tax_return",
      method: "rule",
      phrases: ["declaracion de la renta", "rendimientos del trabajo", "resultado a devolver"],
    });
  });

  test("CLS-03 one phrase is not enough", () => {
    expect(classify(pages("Líquido a percibir: 1.883,57 €"))).toEqual({
      class: "other",
      method: "none",
    });
  });

  test("CLS-04 a tie is other", () => {
    const text =
      "Salario base 2.100,00\nTotal devengado 2.345,67\nSaldo anterior 10\nSaldo final 20";
    expect(classify(pages(text))).toEqual({ class: "other", method: "none" });
  });

  test("CLS-05 a phrase of another class does not change the class", () => {
    const text = "RECIBO DE SALARIO\nCUPS ES9999150452635018DX\nSalario base\nLíquido a percibir";
    expect(classify(pages(text))).toEqual({
      class: "payslip",
      method: "rule",
      phrases: ["recibo de salario", "liquido a percibir", "salario base"],
    });
  });

  test("CLS-06 the same phrase twice counts once", () => {
    expect(classify(pages("Saldo final 10", "Saldo final 20"))).toEqual({
      class: "other",
      method: "none",
    });
  });

  test("CLS-07 accents, capitals and line breaks do not matter", () => {
    expect(classify(pages("LÍQUIDO A\nPERCIBIR   1.883,57\nSalario   base: 2.100,00"))).toEqual({
      class: "payslip",
      method: "rule",
      phrases: ["liquido a percibir", "salario base"],
    });
  });

  test("CLS-08 phrases match whole words only", () => {
    expect(
      classify(pages("Gastos por encima de los ante mínimos, según los notarios y el otorgante.")),
    ).toEqual({ class: "other", method: "none" });
  });

  test("CLS-09 documents of no class are other", () => {
    const texts = [
      `Comunidad de Propietarios Calle Ficticia 12
Estimado vecino:
Le convocamos a la junta ordinaria que se celebrará el próximo jueves 15 de enero a las 19:00
en el portal. Orden del día: aprobación de cuentas, derrama para la reparación del ascensor y
ruegos y preguntas. Rogamos puntual asistencia.
El presidente de la comunidad`,
      `Tortilla de patatas
Ingredientes: 6 huevos, 4 patatas medianas, una cebolla, aceite de oliva y sal.
Pelar y cortar las patatas en láminas finas. Freír a fuego lento con la cebolla durante
veinte minutos. Batir los huevos, mezclar con las patatas escurridas y cuajar por ambos lados.`,
      `INFORME DE ALTA
Servicio de Traumatología
Paciente ingresado por fractura de radio distal izquierdo tras caída casual.
Se realiza reducción cerrada e inmovilización con férula. Evolución favorable.
Tratamiento: paracetamol 1 g cada 8 horas. Revisión en consultas externas en tres semanas.`,
      `CERTIFICADO DE NOTAS
El secretario del Instituto de Educación Secundaria certifica que el alumno ha cursado
primero de Bachillerato con las siguientes calificaciones: Matemáticas 8, Lengua 7,
Inglés 9, Historia 6. Y para que conste, firma el presente certificado.`,
      `RECIBO DE ALQUILER
He recibido de la inquilina la cantidad de 850,00 euros en concepto de renta del mes de
noviembre de 2026 de la vivienda situada en Madrid.
Firmado: el arrendador`,
      `PÓLIZA DE SEGURO DE HOGAR
Condiciones particulares. Tomador del seguro y asegurado: el titular de la vivienda.
Coberturas: incendio, daños por agua, robo y responsabilidad civil hasta 300.000 euros.
Prima anual: 214,30 euros. Duración: un año prorrogable.`,
    ];
    for (const text of texts) {
      expect(classify(pages(text))).toEqual({ class: "other", method: "none" });
    }
  });

  test("CLS-10 nothing to read is other", () => {
    expect(classify(pages(""))).toEqual({ class: "other", method: "none" });
    expect(classify(pages())).toEqual({ class: "other", method: "none" });
    expect(classify(pages("<UNREADABLE> <UNREADABLE>", ""))).toEqual({
      class: "other",
      method: "none",
    });
  });
});
