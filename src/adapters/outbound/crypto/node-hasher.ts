import { createHash, createHmac } from "node:crypto";
import type { Hasher } from "../../../application/ports.ts";

export const nodeHasher: Hasher = {
  hmacSha256: (key, text) => createHmac("sha256", key).update(text, "utf8").digest("hex"),
  sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
};
