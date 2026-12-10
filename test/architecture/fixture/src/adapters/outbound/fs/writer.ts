import { writeFileSync } from "node:fs";
import type { UseCase } from "../../../application/use-case.ts";

export type Written = { useCase: UseCase };
export const write = writeFileSync;
