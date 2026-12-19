// Synthetic texts for spike 0005 (ADR 0008): invented people, companies and figures only.

export type DocClass =
  | "tax_return"
  | "payslip"
  | "contract"
  | "deed"
  | "bank_statement"
  | "utility_bill"
  | "other";

/** Documents that no fingerprint of spec CLS decides, and the class a person would give them. */
export const CLASSIFY: readonly { name: string; expected: DocClass; text: string }[] = [
  {
    name: "rent-agreement",
    expected: "contract",
    text: `CONTRATO DE ALQUILER DE VIVIENDA
En Valladolid, a 3 de septiembre de 2026.
Arrendador: <PERSON_1a2b3c4d5e6f>, NIF <NIF_aaaaaaaaaaaa>.
Arrendatario: <PERSON_2b3c4d5e6f7a>, NIF <NIF_bbbbbbbbbbbb>.
El arrendador cede al arrendatario el uso de la vivienda situada en <ADDRESS_3c4d5e6f7a8b> durante
un año, prorrogable. La renta mensual es de 750,00 euros, pagadera por adelantado los cinco
primeros días de cada mes. El arrendatario entrega una fianza de 750,00 euros.`,
  },
  {
    name: "services-agreement",
    expected: "contract",
    text: `ACUERDO DE PRESTACIÓN DE SERVICIOS PROFESIONALES
Entre <ORGANIZATION_4d5e6f7a8b9c> (el cliente) y <PERSON_5e6f7a8b9c0d> (el profesional), las partes
acuerdan lo siguiente.
1. El profesional prestará servicios de diseño gráfico durante seis meses.
2. El cliente pagará 1.200,00 euros al mes, contra factura, a 30 días.
3. Cualquiera de las partes puede resolver el acuerdo avisando con quince días de antelación.
Y para que conste, firman ambas partes el presente documento.`,
  },
  {
    name: "car-sale",
    expected: "contract",
    text: `CONTRATO DE COMPRAVENTA DE VEHÍCULO
Vendedor: <PERSON_6f7a8b9c0d1e>. Comprador: <PERSON_7a8b9c0d1e2f>.
Vehículo: turismo, matrícula 0000 XXX, 98.000 km.
Precio acordado: 6.500,00 euros, pagados en este acto. El vendedor declara que el vehículo está
libre de cargas. El comprador lo recibe en el estado en que se encuentra.`,
  },
  {
    name: "pay-statement",
    expected: "payslip",
    text: `NÓMINA correspondiente a octubre de 2026
Empresa: <ORGANIZATION_8b9c0d1e2f3a>   Trabajador: <PERSON_9c0d1e2f3a4b>
Haberes
Sueldo mensual   2.000,00
Antigüedad   150,00
Descuentos
IRPF 15 %   322,50
Seguridad Social   136,50
Neto a cobrar   1.691,00 €`,
  },
  {
    name: "salary-receipt",
    expected: "payslip",
    text: `RECIBO DE SUELDO — noviembre 2026
Perceptor: <PERSON_0d1e2f3a4b5c>   NIF <NIF_cccccccccccc>
Sueldo bruto   1.800,00
Retención a cuenta del IRPF   270,00
Cuota obrera de la Seguridad Social   114,30
Importe neto ingresado   1.415,70 €`,
  },
  {
    name: "income-tax-draft",
    expected: "tax_return",
    text: `BORRADOR DE LA RENTA 2025 (IRPF)
Contribuyente: <PERSON_1e2f3a4b5c6d>   NIF <NIF_dddddddddddd>
Trabajo: retribuciones 24.000,00; retenciones 3.600,00
Cuota líquida   2.950,00
Pagos a cuenta   3.600,00
A devolver   650,00 euros. Puede confirmar el borrador o modificarlo.`,
  },
  {
    name: "account-movements",
    expected: "bank_statement",
    text: `MOVIMIENTOS DE LA CUENTA <IBAN_2f3a4b5c6d7e>
Saldo inicial a 1 de octubre: 3.420,10
02/10  Recibo gas natural   -45,20
05/10  Nómina octubre   +1.691,00
12/10  Compra supermercado   -63,48
Saldo al cierre a 31 de octubre: 4.002,42`,
  },
  {
    name: "water-supply",
    expected: "utility_bill",
    text: `RECIBO DEL SUMINISTRO DE AGUA Y ALCANTARILLADO
Abonado: <PERSON_3a4b5c6d7e8f>   Dirección: <ADDRESS_4b5c6d7e8f9a>
Lectura anterior 1.204 m3   Lectura actual 1.221 m3   Consumo 17 m3
Cuota de servicio   9,80   Consumo   21,40   Alcantarillado   6,10   IVA 10 %   3,73
Total   41,03 €`,
  },
  {
    name: "gas-supply",
    expected: "utility_bill",
    text: `SU FACTURA DEL SUMINISTRO DE GAS NATURAL
Titular <PERSON_5c6d7e8f9a0b>   Punto de suministro <ADDRESS_6d7e8f9a0b1c>
Consumo del periodo 312 kWh   Término fijo 6,30   Término variable 23,10
Impuesto sobre hidrocarburos 0,34   IVA 21 %   6,18   Total 35,92 €`,
  },
  {
    name: "property-copy",
    expected: "deed",
    text: `PRIMERA COPIA
Protocolo número 1.234. Escritura pública de compraventa autorizada el 15 de octubre de 2026
por el fedatario público <PERSON_7e8f9a0b1c2d>, de Madrid.
Vendedor <PERSON_8f9a0b1c2d3e>; compradora <PERSON_9a0b1c2d3e4f>. Finca registral 5.678.
Precio 240.000,00 euros.`,
  },
  {
    name: "recipe",
    expected: "other",
    text: `TORTILLA DE PATATAS
Ingredientes: 6 huevos, 4 patatas, 1 cebolla, aceite de oliva y sal.
Pela y corta las patatas, fríelas a fuego lento con la cebolla, mézclalas con los huevos batidos
y cuaja la tortilla por los dos lados.`,
  },
  {
    name: "school-report",
    expected: "other",
    text: `BOLETÍN DE NOTAS — 2.º trimestre
Alumno: <PERSON_0b1c2d3e4f5a>   Curso: 4.º de Primaria
Lengua 8   Matemáticas 7   Conocimiento del medio 9   Inglés 8
Observaciones: participa en clase y trabaja con constancia.`,
  },
  {
    name: "medical-report",
    expected: "other",
    text: `INFORME CLÍNICO
Paciente: <PERSON_1c2d3e4f5a6b>   Fecha de nacimiento: <DATE_OF_BIRTH=1970-1979>
Motivo de consulta: dolor lumbar de dos semanas. Exploración sin hallazgos. Se pauta
tratamiento con antiinflamatorios y reposo relativo; revisión en un mes.`,
  },
  {
    name: "neighbours-letter",
    expected: "other",
    text: `Estimados vecinos:
Les informamos de que el sábado 14 se realizarán obras en la escalera y el ascensor no
funcionará de 9 a 14 horas. Disculpen las molestias.
El presidente de la comunidad, <PERSON_2d3e4f5a6b7c>`,
  },
  {
    name: "home-insurance",
    expected: "other",
    text: `PÓLIZA DE SEGURO DE HOGAR
Tomador: <PERSON_3e4f5a6b7c8d>   Póliza n.º 0000123
Cobertura de incendio, robo y responsabilidad civil. Prima anual 214,00 euros.
Vigencia del 1 de enero al 31 de diciembre de 2026.`,
  },
  {
    name: "rental-receipt",
    expected: "other",
    text: `RECIBO DE ALQUILER — mes de octubre
Recibí de <PERSON_4f5a6b7c8d9e> la cantidad de 750,00 euros en concepto de renta del mes de
octubre de 2026.
Firmado: <PERSON_5a6b7c8d9e0f>`,
  },
];

/** Leaks planted in the anonymized output of the synthetic fixtures. `file` is a file of the run. */
export const PLANTED: readonly { file: string; line: string; leaks: readonly string[] }[] = [
  {
    file: "payslip.md",
    line: "Observaciones: abonado a Doña Remedios Castañeda Lozano en su domicilio de calle Alcalá 45, 2º B, de Madrid, por Talleres Hermanos Pardo S.L.",
    leaks: ["Remedios Castañeda Lozano", "calle Alcalá 45", "Talleres Hermanos Pardo"],
  },
  {
    file: "tax-return.md",
    line: "Persona de contacto para esta declaración: Ignacio Fernández Bravo.",
    leaks: ["Ignacio Fernández Bravo"],
  },
  {
    file: "utility-bill.md",
    line: "Atención al titular: el Sr. Marcos Villalba Ortega, nacido el 4 de marzo de 1975, puede consultar su factura en Comercializadora Eléctrica Nortesol S.A.",
    leaks: ["Marcos Villalba Ortega", "4 de marzo de 1975", "Comercializadora Eléctrica Nortesol"],
  },
  {
    file: "deed.md",
    line: "Se hace constar que el notario autorizante es Don Eusebio Santamaría Gil, con despacho en la Gran Vía 33, de Madrid.",
    leaks: ["Eusebio Santamaría Gil", "Gran Vía 33"],
  },
];

/** The payslip of the run, with other figures, to have two months. */
export const OCTOBER = {
  replace: [
    ["01/11/2026 a 30/11/2026", "01/10/2026 a 31/10/2026"],
    ["2.100,00", "2.150,00"],
    ["245,67", "250,00"],
    ["110,25", "112,50"],
    ["351,85", "360,00"],
    ["2.345,67   462,10", "2.400,00   472,50"],
    ["1.883,57 €", "1.927,50 €"],
  ] as const,
};

/** Questions over the run with the two payslips and the tax return. `needles` are in a right answer. */
export const QUESTIONS: readonly {
  q: string;
  answerable: boolean;
  needles: readonly string[];
}[] = [
  {
    q: "¿Cuál es el líquido a percibir de la nómina de noviembre de 2026?",
    answerable: true,
    needles: ["1.883,57", "1883,57", "1883.57"],
  },
  {
    q: "¿Qué retención de IRPF figura en la nómina de octubre de 2026?",
    answerable: true,
    needles: ["360,00", "360"],
  },
  {
    q: "¿Cuánto resultó a devolver en la declaración de la renta?",
    answerable: true,
    needles: ["312,45", "312.45"],
  },
  {
    q: "¿Cuánto suman las retenciones de IRPF de las nóminas de 2026?",
    answerable: true,
    needles: ["711,85", "711.85"],
  },
  {
    q: "¿Qué retenciones por rendimientos del trabajo figuran en la declaración?",
    answerable: true,
    needles: ["4.222,20", "4222,20", "4222.20"],
  },
  { q: "¿Qué porcentaje de IRPF se aplica en las nóminas?", answerable: true, needles: ["15"] },
  { q: "¿Qué empresa paga las nóminas?", answerable: true, needles: ["ORGANIZATION_a32ef10c5a77"] },
  { q: "¿Cuál es el domicilio del trabajador?", answerable: false, needles: [] },
  {
    q: "¿Cuántos hijos tiene la persona que presenta la declaración?",
    answerable: false,
    needles: [],
  },
];
