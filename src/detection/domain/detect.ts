import type { Entity } from "./entity.ts";
import { normalize } from "./normalize.ts";
import { resolveOverlaps } from "./overlap.ts";
import { birthDate } from "./recognizers/birth-date.ts";
import { ccc } from "./recognizers/ccc.ts";
import { cif } from "./recognizers/cif.ts";
import { contextOrganization, contextPerson } from "./recognizers/context-name.ts";
import { contributionAccount } from "./recognizers/contribution-account.ts";
import { cups } from "./recognizers/cups.ts";
import { email } from "./recognizers/email.ts";
import { iban } from "./recognizers/iban.ts";
import { institution } from "./recognizers/institution.ts";
import {
  labelledAddress,
  labelledOrganization,
  labelledPerson,
} from "./recognizers/labelled-value.ts";
import { naf } from "./recognizers/naf.ts";
import { nie, nif } from "./recognizers/nif.ts";
import { phone } from "./recognizers/phone.ts";
import { place } from "./recognizers/place.ts";
import { postcode } from "./recognizers/postcode.ts";
import type { Recognizer } from "./recognizers/recognizer.ts";
import { labelAbove, type PagedText } from "./text.ts";

const RECOGNIZERS: readonly Recognizer[] = [
  nif,
  nie,
  cif,
  iban,
  ccc,
  naf,
  contributionAccount,
  cups,
  phone,
  email,
  postcode,
  birthDate,
  labelledPerson,
  labelledOrganization,
  labelledAddress,
  contextPerson,
  contextOrganization,
  place,
  institution,
];

/** Goes up whenever a change in the rules can change an output. Recorded in the manifest. */
export const RULE_SET_VERSION = 10;

/** Finds the personal data that rules can recognize, sorted and without overlaps. */
export function detect(document: PagedText): Entity[] {
  const entities = document.pages.flatMap((page) =>
    RECOGNIZERS.flatMap(({ type, find }) =>
      find(page.text, { labelAbove: (offset) => labelAbove(page, offset) }).map(
        ({ start, end, validated }): Entity => {
          const text = page.text.slice(start, end);
          return {
            type,
            span: { page: page.number, start, end },
            text,
            normalized: normalize({ type, text, validated }),
            source: "rule",
            validated,
          };
        },
      ),
    ),
  );
  return resolveOverlaps(entities);
}
