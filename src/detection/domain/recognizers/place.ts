import { candidates, NOT_AFTER_WORD, NOT_BEFORE_WORD, type Recognizer } from "./recognizer.ts";

// Addresses with no label (spec DET-81 to DET-84): a street after its kind (`C/`, `Avda.`), the
// town after a postcode, and a Spanish province or large town on its own. Nothing can check them,
// so they are never validated.

/** A word that starts with a capital: `Pío`, `Begiristain`, `XII`, `Dr.`. */
const CAPITALIZED = `(?!(?:E-?mail|Tel|Tfno|Teléfono|Telf|Fax|Correo|España|Spain)${NOT_BEFORE_WORD})\\p{Lu}[\\p{L}'’-]*\\.?`;
/** Small words inside a name: `Paseo de la Castellana`, `Sant Joan de Déu`. */
const JOINER = "(?:de|del|la|las|los|el|d['’]|l['’]|dels|i|y)";
/** Up to six words of a name, the first and the last with a capital. */
const PLACE_NAME = `${CAPITALIZED}(?:[ \\u00A0](?:${JOINER}[ \\u00A0])*${CAPITALIZED}){0,5}`;

/** The kinds of street, as written before the name. */
export const STREET_KINDS = [
  "C/\\.?",
  "C\\./",
  "Calle",
  "Carrer",
  "Avda\\.?",
  "Avd\\.",
  "Av\\.",
  "Avenida",
  "Avinguda",
  "Paseo",
  "Pº\\.?",
  "Passeig",
  "Plaza",
  "Pza\\.?",
  "Pz\\.",
  "Pl\\.",
  "Plaça",
  "Travesía",
  "Urbanización",
  "Urb\\.",
  "Ronda",
  "Rambla",
  "Glorieta",
  "Camino",
  "Carretera",
  "Ctra\\.",
  "Polígono",
  "Pol\\.",
  "Pasaje",
  "Vía",
];

/** The number of a street: `36`, `20B`, `nº 29`, `s/n`. */
const NUMBER = "(?:n[ºo°]\\.?[ \\u00A0]*)?(?:\\d+[A-Za-z]?\\b|s/n)";
/** One piece of the floor and door after the number: `5.º`, `E`, `2º-A`, `A-Sur`, `piso`, `Local 3`. */
const FLOOR_PIECE =
  "(?:\\d{1,3}(?:[.,]?[ºª°o])?(?:-?\\p{Lu}\\b)?|[ºª°]|\\p{Lu}(?:-\\p{Lu}\\p{Ll}+)?\\b|(?:piso|puerta|pta\\.?|esc\\.?|escalera|bajo|izda\\.?|dcha\\.?|izq\\.?|local|planta|apto\\.?|ed\\.)(?![\\p{L}]))";
const FLOOR = `(?:(?:[ \\u00A0]*[,-][ \\u00A0]*|[ \\u00A0]+)${FLOOR_PIECE}){0,6}`;

const STREET = new RegExp(
  `${NOT_AFTER_WORD}(?:${STREET_KINDS.join("|")})[ \\u00A0]*(?:${JOINER}[ \\u00A0]+)*${PLACE_NAME}` +
    `(?:(?:[ \\u00A0]*,[ \\u00A0]*|[ \\u00A0]+)${NUMBER}${FLOOR})?${NOT_BEFORE_WORD}`,
  "gu",
);

/** The town after a postcode: `28046 Madrid`, `08950 Esplugues de Llobregat`. */
const TOWN_AFTER_POSTCODE = new RegExp(
  `(?<=${NOT_AFTER_WORD}(?:0[1-9]|[1-4]\\d|5[0-2])\\d{3}(?:,?[ \\u00A0]|[ \\u00A0]?-[ \\u00A0]?))${PLACE_NAME}${NOT_BEFORE_WORD}`,
  "gu",
);

/**
 * Provinces, their capitals and the largest towns, as written in Spanish and in the language of
 * the place. A town that is also a common surname or word is left out (`León`, `Soria`, `Lugo`,
 * `Toledo` stay in: they are rarely a surname in a document, and hiding one more word is safe).
 */
const TOWNS = [
  "A Coruña",
  "La Coruña",
  "Álava",
  "Araba",
  "Albacete",
  "Alicante",
  "Alacant",
  "Almería",
  "Asturias",
  "Oviedo",
  "Gijón",
  "Ávila",
  "Badajoz",
  "Mérida",
  "Barcelona",
  "Bilbao",
  "Bizkaia",
  "Vizcaya",
  "Burgos",
  "Cáceres",
  "Cádiz",
  "Jerez de la Frontera",
  "Algeciras",
  "Cantabria",
  "Santander",
  "Castellón",
  "Castelló",
  "Ciudad Real",
  "Córdoba",
  "Cuenca",
  "Girona",
  "Gerona",
  "Granada",
  "Guadalajara",
  "Gipuzkoa",
  "Guipúzcoa",
  "Donostia",
  "San Sebastián",
  "Huelva",
  "Huesca",
  "Illes Balears",
  "Islas Baleares",
  "Palma de Mallorca",
  "Jaén",
  "León",
  "Lleida",
  "Lérida",
  "Lugo",
  "Madrid",
  "Málaga",
  "Marbella",
  "Murcia",
  "Cartagena",
  "Navarra",
  "Pamplona",
  "Iruña",
  "Ourense",
  "Orense",
  "Palencia",
  "Las Palmas de Gran Canaria",
  "Las Palmas",
  "Gran Canaria",
  "Pontevedra",
  "Vigo",
  "La Rioja",
  "Logroño",
  "Salamanca",
  "Santa Cruz de Tenerife",
  "Tenerife",
  "Segovia",
  "Sevilla",
  "Soria",
  "Tarragona",
  "Reus",
  "Teruel",
  "Toledo",
  "Talavera de la Reina",
  "Valencia",
  "València",
  "Valladolid",
  "Vitoria",
  "Gasteiz",
  "Zamora",
  "Zaragoza",
  "Ceuta",
  "Melilla",
  "Santiago de Compostela",
  "Ferrol",
  "L'Hospitalet de Llobregat",
  "Hospitalet de Llobregat",
  "Esplugues de Llobregat",
  "Sant Vicenç dels Horts",
  "Badalona",
  "Terrassa",
  "Sabadell",
  "Mataró",
  "Getafe",
  "Leganés",
  "Alcalá de Henares",
  "Alcorcón",
  "Móstoles",
  "Fuenlabrada",
  "Villaviciosa de Odón",
  "Elche",
  "Elx",
  "Torrevieja",
  "Benidorm",
  "Villajoyosa",
  "Alhaurín de la Torre",
  "Dos Hermanas",
  "Avilés",
  "Ponferrada",
  "Tarancón",
];

const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A town of the list, not inside a longer run of capitalized words, and not ending the name of a
 * place (`Hospital Universitario de Salamanca`, `Comunidad de Madrid`): that is the model's. A
 * word that starts a line or a sentence before `de` is not a name: `Natural de Madrid`.
 */
const TOWN = new RegExp(
  `(?<!\\p{Lu}[\\p{L}.'’-]*[ \\u00A0]+)(?<![\\p{L}\\p{N},;] \\p{Lu}[\\p{L}'’-]*[ \\u00A0]+(?:de|del)[ \\u00A0]+)${NOT_AFTER_WORD}(?:${[
    ...TOWNS,
  ]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegex)
    .join("|")})${NOT_BEFORE_WORD}(?![ \\u00A0]+\\p{Lu})`,
  "gu",
);

export const place: Recognizer = {
  type: "ADDRESS",
  find: (text) =>
    [STREET, TOWN_AFTER_POSTCODE, TOWN].flatMap((pattern) =>
      candidates(text, pattern).map(({ start, end }) => ({ start, end, validated: false })),
    ),
};
