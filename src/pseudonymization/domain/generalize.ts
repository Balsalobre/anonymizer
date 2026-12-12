import type { SensitiveValue } from "./sensitive-value.ts";

/** By the first two digits of the postcode: 01 is the first one. */
const PROVINCES = [
  "Álava",
  "Albacete",
  "Alicante",
  "Almería",
  "Ávila",
  "Badajoz",
  "Illes Balears",
  "Barcelona",
  "Burgos",
  "Cáceres",
  "Cádiz",
  "Castellón",
  "Ciudad Real",
  "Córdoba",
  "A Coruña",
  "Cuenca",
  "Girona",
  "Granada",
  "Guadalajara",
  "Gipuzkoa",
  "Huelva",
  "Huesca",
  "Jaén",
  "León",
  "Lleida",
  "La Rioja",
  "Lugo",
  "Madrid",
  "Málaga",
  "Murcia",
  "Navarra",
  "Ourense",
  "Asturias",
  "Palencia",
  "Las Palmas",
  "Pontevedra",
  "Salamanca",
  "Santa Cruz de Tenerife",
  "Cantabria",
  "Segovia",
  "Sevilla",
  "Soria",
  "Tarragona",
  "Teruel",
  "Toledo",
  "Valencia",
  "Valladolid",
  "Bizkaia",
  "Zamora",
  "Zaragoza",
  "Ceuta",
  "Melilla",
];

/** The coarser value of a quasi-identifier, or `undefined` if the entity needs a token instead. */
export function generalize({ type, text, validated }: SensitiveValue): string | undefined {
  if (!validated) return undefined;
  if (type === "POSTCODE") return PROVINCES[Number(text.slice(0, 2)) - 1];
  if (type === "DATE_OF_BIRTH") return decade(text);
  return undefined;
}

function decade(date: string): string | undefined {
  const year = /\d{4}/.exec(date)?.[0];
  if (year === undefined) return undefined;
  const start = Math.floor(Number(year) / 10) * 10;
  return `${start}-${start + 9}`;
}
