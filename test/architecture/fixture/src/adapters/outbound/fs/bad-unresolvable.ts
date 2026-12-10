// @ts-expect-error: the missing module is the point of this file.
import { missing } from "./missing.ts";

export const value = missing;
