import type { Token } from "../domain/token.ts";

export type UseCase = (input: string) => Token;
