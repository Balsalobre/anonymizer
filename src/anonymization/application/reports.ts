/** What of a report the commands that read a run's output use; anything else is not checked. */
export interface ReadReport {
  readonly documentClass: string;
  readonly entities: readonly {
    readonly type: string;
    readonly token?: string;
    readonly start: number;
  }[];
}

/** The class and the entities of the report a run wrote, or undefined if it is not one. */
export function readReport(report: string): ReadReport | undefined {
  let value: unknown;
  try {
    value = JSON.parse(report);
  } catch {
    return undefined;
  }
  if (!isRecord(value)) return undefined;
  const documentClass = isRecord(value["classification"])
    ? value["classification"]["class"]
    : undefined;
  const raw = value["entities"];
  if (typeof documentClass !== "string" || !Array.isArray(raw)) return undefined;
  const entities = raw
    .filter(isRecord)
    .flatMap(({ type, token, start }) =>
      typeof type === "string" && typeof start === "number"
        ? [{ type, start, ...(typeof token === "string" ? { token } : {}) }]
        : [],
    );
  return { documentClass, entities };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
