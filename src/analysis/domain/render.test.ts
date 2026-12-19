import { describe, expect, test } from "bun:test";
import { analyze } from "./analyze.ts";
import { euros, renderMarkdown } from "./render.ts";

describe("ANA-18 the Markdown", () => {
  test("ANA-18 the Markdown", () => {
    const slips = Array.from({ length: 12 }, (_, i) => {
      const mm = String(i + 1).padStart(2, "0");
      return {
        name: `p${mm}`,
        documentClass: "payslip",
        text: `Periodo: 01/${mm}/2025 a 28/${mm}/2025\nTotal   2.345,67   462,10\nRetención IRPF 15,00 %   351,85\nLíquido a percibir   1.883,57 €`,
        entities: [{ type: "NIF", token: "<NIF_aaaaaaaaaaaa>", start: 1 }],
      };
    });
    const renta = {
      name: "renta",
      documentClass: "tax_return",
      text: "DECLARACIÓN DE LA RENTA 2025\nRetribuciones dinerarias   0003   28.148,04\nRetenciones por rendimientos del trabajo   0596   4.222,20\nResultado a devolver   0695   -312,45",
      entities: [{ type: "NIF", token: "<NIF_aaaaaaaaaaaa>", start: 1 }],
    };
    const markdown = renderMarkdown(analyze([...slips, renta]));
    expect(markdown).toContain("## <NIF_aaaaaaaaaaaa>");
    expect(markdown).toContain(
      "| 2025 | 28148.04 | tax return |  | 12 (months 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12) | 4222.20 | 15.00 % | 4222.20 | refund 312.45 | 3909.75 | 13.89 % | 0.00 | 0.00 |",
    );
    expect(markdown).toContain("| renta | tax_return | used |  |");
    expect(markdown.endsWith("\n")).toBe(true);
  });

  test("ANA-18 euros", () => {
    expect([euros(281480), euros(-31245), euros(5), euros(0)]).toEqual([
      "2814.80",
      "-312.45",
      "0.05",
      "0.00",
    ]);
  });
});
