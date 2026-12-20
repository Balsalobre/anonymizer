import type { EntityType } from "../../../shared/entity-type.ts";

/**
 * Words of medicine the model reads as names (spec NER-14, NER-15): hospital services and units,
 * test and disease acronyms, and eponyms. Kept short and specific: a word here is never
 * pseudonymized when the model finds it alone, so a real surname must not be in it.
 */

const fold = (word: string): string => word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The first word of a part of a hospital, not of a hospital: `Servicio de Urología`. */
const UNIT_WORDS = new Set(
  [
    "servicio",
    "servicios",
    "servei",
    "unidad",
    "unidades",
    "seccion",
    "departamento",
    "departament",
    "area",
    "consulta",
    "planta",
    "secretaria",
    "direccion",
  ].map(fold),
);

/** Specialties and words that only join them: `Medicina Interna`, `Oncología Médica`. */
const SPECIALTY_WORDS = new Set(
  [
    "medicina",
    "interna",
    "intensiva",
    "intensivos",
    "nuclear",
    "preventiva",
    "legal",
    "forense",
    "medica",
    "infantil",
    "pediatrica",
    "pediatria",
    "neonatologia",
    "urgencias",
    "urologia",
    "nefrologia",
    "neurologia",
    "neurocirugia",
    "oncologia",
    "radioterapica",
    "hematologia",
    "oftalmologia",
    "dermatologia",
    "reumatologia",
    "endocrinologia",
    "gastroenterologia",
    "digestivo",
    "digestologia",
    "traumatologia",
    "radiologia",
    "psiquiatria",
    "ginecologia",
    "obstetricia",
    "cardiologia",
    "neumologia",
    "anestesiologia",
    "reanimacion",
    "cirugia",
    "plastica",
    "vascular",
    "maxilofacial",
    "farmacia",
    "nutricion",
    "anatomia",
    "patologica",
    "patologia",
    "infecciosas",
    "terapia",
    "ocupacional",
    "cuidados",
    "agudos",
    "dolor",
    "hospitalizacion",
    "domicilio",
    "y",
    "de",
    "del",
    "la",
    "el",
  ].map(fold),
);

/** Tests, diseases and units written as acronyms. Never a name, never a company. */
const ACRONYMS = new Set(
  [
    "tc",
    "tac",
    "rx",
    "rnm",
    "rm",
    "eco",
    "eeg",
    "ecg",
    "emg",
    "oct",
    "uci",
    "uvi",
    "eswl",
    "ercp",
    "paaf",
    "ema",
    "ef",
    "fvc",
    "vih",
    "hla",
    "les",
    "epoc",
    "erc",
    "itus",
    "itu",
    "aines",
    "hdfvvc",
    "qt",
    "rt",
    "vhl",
    "fae",
  ].map(fold),
);

/** Eponyms that are not Spanish surnames: `tinción de Ziehl Neelsen`, `sonda de Foley`. */
const EPONYMS = new Set(
  [
    "ziehl",
    "neelsen",
    "lowenstein",
    "lowestein",
    "doppler",
    "foley",
    "crohn",
    "cockcroft",
    "gault",
    "kaposi",
    "hashimoto",
    "langerhans",
    "schwann",
    "leydig",
    "karnofsky",
    "billroth",
    "retzius",
    "bence",
    "fuhrman",
    "furhman",
    "meckel",
    "klippel",
    "trenaunay",
    "schonleich",
    "henoch",
    "zellballen",
    "penrose",
    "gerota",
    "bosniak",
    "maddrey",
    "nikolsky",
    "ahlbach",
    "fagerstrom",
    "grocott",
    "grocot",
    "tuohy",
    "madelung",
    "scopinaro",
    "mc",
    "burney",
  ].map(fold),
);

/** A noun of medicine before `de`: what follows is the eponym of a test, a sign or a disease. */
const EPONYM_NOUNS = new Set(
  [
    "tincion",
    "sonda",
    "enfermedad",
    "sindrome",
    "diverticulo",
    "formula",
    "incision",
    "conducto",
    "tecnica",
    "aguja",
    "celulas",
    "celula",
    "empalizadas",
    "clasificacion",
    "escala",
    "signo",
    "maniobra",
    "test",
    "prueba",
    "criterio",
    "criterios",
    "indice",
    "cultivo",
    "medio",
    "tumor",
    "grado",
    "estadio",
    "tiroiditis",
    "sarcoma",
    "ley",
    "punto",
    "fascia",
    "operacion",
    "reaccion",
    "proteina",
    "proteinuria",
  ].map(fold),
);

/** Words that start the name of a place of care or study: `Hospital`, `Clínica`, `Universidad`. */
const INSTITUTION_WORDS = new Set(
  [
    "hospital",
    "clinica",
    "complejo",
    "centro",
    "universidad",
    "instituto",
    "fundacion",
    "consorcio",
    "sanatorio",
    "policlinica",
    "ambulatorio",
    "facultad",
  ].map(fold),
);

/**
 * Where the institution starts in an organization that begins with a unit of it: in
 * `Servicio de Urgencias del Hospital San Agustín`, the offset of `Hospital`. Zero when it does not
 * begin with a unit; `undefined` when it does and names no institution after it (NER-14).
 */
export function institutionStart(text: string): number | undefined {
  const words = [...text.matchAll(WORDS)];
  const first = words[0];
  if (first === undefined || !UNIT_WORDS.has(fold(first[0]))) return 0;
  return words.slice(1).find((word) => INSTITUTION_WORDS.has(fold(word[0])))?.index;
}

const ROMAN = /^[ivx]+$/;
const WORDS = /[\p{L}\p{N}]+/gu;

/** The words of `text`, folded. */
const wordsOf = (text: string): string[] => (text.match(WORDS) ?? []).map(fold);

/**
 * True when a model's entity is a word of medicine and not a name: a hospital unit or a specialty
 * read as an organization (NER-14), an acronym or an eponym read as either (NER-15). `before` is
 * the text just before the entity on the page.
 */
export function isClinicalTerm(type: EntityType, text: string, before: string): boolean {
  const words = wordsOf(text);
  const first = words[0];
  if (first === undefined) return false;
  if (words.every((word) => ACRONYMS.has(word))) return true;
  if (type === "ORGANIZATION") {
    if (words.every((word) => SPECIALTY_WORDS.has(word))) return true;
  }
  if (type === "PERSON") {
    if (words.every((word) => EPONYMS.has(word))) return true;
    if (/\S$/.test(before)) return false;
    const [noun = "", de] = wordsOf(before).slice(-2);
    if (de === "de" && (EPONYM_NOUNS.has(noun) || ROMAN.test(noun))) return true;
  }
  return false;
}
