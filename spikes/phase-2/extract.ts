import { PDFiumLibrary } from "@hyzyla/pdfium";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const pdfjs = async (bytes: Uint8Array) => {
  const task = getDocument({
    data: bytes.slice(),
    isEvalSupported: false,
    useSystemFonts: false,
    verbosity: 0,
  });
  const doc = await task.promise;
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    out.push(
      items
        .map((i) =>
          "str" in i
            ? `${i.transform.map((v: number) => Math.round(v)).join(",")} w${Math.round(i.width)} ${JSON.stringify(i.str)}${i.hasEOL ? " EOL" : ""}`
            : "mark",
        )
        .join("\n"),
    );
  }
  return out;
};
const pdfium = async (bytes: Uint8Array) => {
  const lib = await PDFiumLibrary.init();
  const doc = await lib.loadDocument(bytes);
  return [...doc.pages()].map((p) => p.getText());
};
const poppler = async (file: string, ...flags: string[]) => {
  const p = Bun.spawnSync(["pdftotext", ...flags, file, "-"]);
  if (p.exitCode) throw new Error(`exit ${p.exitCode} ${p.stderr}`);
  return [p.stdout.toString()];
};
for (const name of ["form", "blank", "locked", "broken"]) {
  const file = `out/${name}.pdf`;
  const bytes = await Bun.file(file).bytes();
  for (const [tool, run] of Object.entries({
    pdfjs: () => pdfjs(bytes),
    pdfium: () => pdfium(bytes),
    "poppler -layout": () => poppler(file, "-layout"),
  })) {
    const t = performance.now();
    try {
      const r = await run();
      console.log(
        `\n##### ${name} ${tool} ${Math.round(performance.now() - t)}ms\n${r.join("\n--page--\n")}`,
      );
    } catch (e) {
      console.log(`\n##### ${name} ${tool} ERROR ${(e as Error).name}: ${(e as Error).message}`);
    }
  }
}
