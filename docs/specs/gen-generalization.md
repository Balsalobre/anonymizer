# Generalization

- **Code:** GEN
- **Status:** done
- **Last reviewed:** 2026-12-10

## Goal

Replace attributes that help identify someone in combination with coarser ones that are still
useful for analysis (ADR 0004).

## Rules

| Entity (validated) | Becomes                     | Example                     |
| ------------------ | --------------------------- | --------------------------- |
| `POSTCODE`         | Province, by its two digits | `<POSTCODE=Madrid>`         |
| `DATE_OF_BIRTH`    | Decade of birth             | `<DATE_OF_BIRTH=1980-1989>` |

- The `=` tells a generalized value from a token. A colon would not work: Markdown reads
  `<POSTCODE:Madrid>` as a link.
- A generalized entity has **no token**: a token would keep the exact value joinable.
- An invalid postcode or date gets a token instead (`PSE`): it is never left in sight.
- Amounts and dates other than the date of birth are not touched: they are the data to analyse.

### Provinces

01 Álava · 02 Albacete · 03 Alicante · 04 Almería · 05 Ávila · 06 Badajoz · 07 Illes Balears ·
08 Barcelona · 09 Burgos · 10 Cáceres · 11 Cádiz · 12 Castellón · 13 Ciudad Real · 14 Córdoba ·
15 A Coruña · 16 Cuenca · 17 Girona · 18 Granada · 19 Guadalajara · 20 Gipuzkoa · 21 Huelva ·
22 Huesca · 23 Jaén · 24 León · 25 Lleida · 26 La Rioja · 27 Lugo · 28 Madrid · 29 Málaga ·
30 Murcia · 31 Navarra · 32 Ourense · 33 Asturias · 34 Palencia · 35 Las Palmas · 36 Pontevedra ·
37 Salamanca · 38 Santa Cruz de Tenerife · 39 Cantabria · 40 Segovia · 41 Sevilla · 42 Soria ·
43 Tarragona · 44 Teruel · 45 Toledo · 46 Valencia · 47 Valladolid · 48 Bizkaia · 49 Zamora ·
50 Zaragoza · 51 Ceuta · 52 Melilla

## Scenarios

### GEN-01 · Postcode to province

- **Given** the text `C.P. 28013`
- **When** it is processed
- **Then** the text is `C.P. <POSTCODE=Madrid>`
- **Test:** `src/pseudonymization/domain/generalize.test.ts` › "GEN-01"

### GEN-02 · Every province

- **Given** the prefixes `01` to `52`
- **When** they are generalized
- **Then** each gives the province in the list, for example `01001` Álava and `52001` Melilla
- **Test:** `src/pseudonymization/domain/generalize.test.ts` › "GEN-02"

### GEN-03 · Date of birth to decade

- **Given** each of `12/03/1980`, `1989-12-31` and `1 de enero de 1985` after `Fecha de nacimiento: `
- **When** it is processed
- **Then** each becomes `<DATE_OF_BIRTH=1980-1989>`; `01/01/1990` becomes
  `<DATE_OF_BIRTH=1990-1999>`
- **Test:** `src/pseudonymization/domain/generalize.test.ts` › "GEN-03"

### GEN-04 · Invalid values get a token

- **Given** the test key and each of `C.P. 99001` and `Fecha de nacimiento: 31/02/1980`
- **When** it is processed
- **Then** the value becomes a token (`<POSTCODE_b285cfdf6dde>` for the first)
- **Test:** `src/pseudonymization/domain/generalize.test.ts` › "GEN-04"; known token in
  `src/pseudonymization/application/pseudonymization.test.ts` › "GEN-04"

### GEN-05 · What is kept

- **Given** the text `Nómina de 30/11/2026. Líquido: 1.234,56 €`
- **When** it is processed
- **Then** the text does not change
- **Test:** `src/pseudonymization/domain/generalize.test.ts` › "GEN-05"

## Out of scope / pending

- Street address to municipality (phase 3, needs `NER`) and class-specific fields (phase 6, `CLS`).
- Combinations can still single someone out, such as Melilla and a decade long ago. Formal
  k-anonymity is out of scope (ADR 0004).
