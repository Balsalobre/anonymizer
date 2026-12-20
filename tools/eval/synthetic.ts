// The synthetic corpus (ADR 0008): invented documents with their personal data marked, for
// `make eval`. Values come from the same invented person as the fixtures, always the same ones.
import { HOME, inventPerson, inventSeller } from "../fixtures/values.ts";

export const CORPUS_FOLDER = "test/corpus";

export interface CorpusFile {
  readonly name: string;
  readonly content: string;
}

const m = (type: string, value: string): string => `[[${type}|${value}]]`;

export function syntheticCorpus(): CorpusFile[] {
  const p = inventPerson();
  const seller = inventSeller();
  const person = m("PERSON", p.name);
  const employer = m("ORGANIZATION", p.employer);
  const home = m("ADDRESS", HOME);
  const files: Record<string, string> = {
    "labelled-fields.txt": `DOCUMENTO SINTÉTICO
Nombre: ${person}
NIF: ${m("NIF", p.nif)}
Fecha de nacimiento: ${m("DATE_OF_BIRTH", p.birthDate)}
Domicilio: ${home}
Teléfono: ${m("PHONE", p.phone)}
Correo electrónico: ${m("EMAIL", p.email)}
IBAN: ${m("IBAN", p.iban)}
Número de afiliación: ${m("NAF", p.naf)}
`,
    "letter-running-text.txt": `DOCUMENTO SINTÉTICO
[[SKIP|Madrid]], 3 de noviembre de 2026

Estimada ${person}:

Le escribimos desde ${employer} para confirmarle que su solicitud ha sido recibida. Si tiene
cualquier duda, puede llamar al ${m("PHONE", p.phone)} o escribir a ${m("EMAIL", p.email)}.
Hemos tomado nota de su domicilio, ${home}, y de su NIF ${m("NIF", p.nif)}.

Un saludo,
${m("PERSON", seller.name)}
`,
    "bank-movements.txt": `DOCUMENTO SINTÉTICO
EXTRACTO DE CUENTA
Titular   ${person}
NIF   ${m("NIF", p.nif)}
IBAN   ${m("IBAN", p.iban)}
Fecha   Concepto   Importe
03/11/2026   Recibo Comercializadora Ficticia de Energía, S.A.   -74,57
12/11/2026   Transferencia de ${m("PERSON", seller.name)}   150,00
28/11/2026   Nómina ${employer}   1.883,57
30/11/2026   Comisión de mantenimiento   -3,00
`,
    "employment-contract.txt": `DOCUMENTO SINTÉTICO
CONTRATO DE TRABAJO
En [[SKIP|Madrid]], a 1 de septiembre de 2026.
REUNIDOS
De una parte, ${employer}, con CIF ${m("CIF", p.employerCif)}, en adelante la empresa.
De otra parte, ${person}, con NIF ${m("NIF", p.nif)}, con domicilio en ${home}, en adelante la
persona trabajadora.
Primera. La persona trabajadora prestará sus servicios como técnica administrativa.
Segunda. El contrato es por tiempo indefinido, con un periodo de prueba de dos meses.
`,
    "foreigner-identity.txt": `DOCUMENTO SINTÉTICO
Certificado de registro
Nombre: ${person}
NIE: ${m("NIE", p.nie)}
Fecha de nacimiento: ${m("DATE_OF_BIRTH", p.birthDate)}
`,
    "utility-bill.txt": `DOCUMENTO SINTÉTICO
FACTURA DE ELECTRICIDAD
Titular   ${person}
Dirección de suministro   ${home}
CUPS   ${m("CUPS", p.cups)}
NIF   ${m("NIF", p.nif)}
Se cargará en la cuenta   ${m("IBAN", p.iban)}
Total a pagar   74,57 €
`,
    "payslip-text.txt": `DOCUMENTO SINTÉTICO
RECIBO DE SALARIOS
Empresa   ${employer}
CIF   ${m("CIF", p.employerCif)}
Código cuenta de cotización   ${m("CONTRIBUTION_ACCOUNT", p.contributionAccount)}
Trabajador   ${person}
NIF   ${m("NIF", p.nif)}
Nº afiliación   ${m("NAF", p.naf)}
Salario base   1.883,57
`,
    "no-personal-data.txt": `DOCUMENTO SINTÉTICO
Informe trimestral de ventas
El periodo 01/07/2026 a 30/09/2026 cerró con 1.245 unidades vendidas, un importe de 88.402,15 euros
y un margen del 21 %. Referencia interna 2026-0457. Consulte el anexo 3 y la tabla 12.
`,
  };
  return Object.entries(files).map(([name, content]) => ({ name, content }));
}
