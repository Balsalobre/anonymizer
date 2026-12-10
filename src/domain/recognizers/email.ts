import { candidates, type Recognizer, wholeValue } from "./recognizer.ts";

const EMAIL = wholeValue(
  "[\\p{L}\\p{N}_][\\p{L}\\p{N}_.%+'-]{0,63}@(?:[\\p{L}\\p{N}-]{1,63}\\.)+\\p{L}{2,}",
);

export const email: Recognizer = {
  type: "EMAIL",
  find: (text) =>
    candidates(text, EMAIL).map(({ start, end }) => ({ start, end, validated: true })),
};
