/** The whole screen: one page, one script, no external resource (nothing to load from outside). */
export function renderPage(nonce: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Anonymizer</title>
<style nonce="${nonce}">
  :root { color-scheme: light dark; --line: #8884; --muted: #888; }
  body { font: 15px/1.5 system-ui, sans-serif; margin: 0 auto; max-width: 1200px; padding: 16px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  p.lead { margin: 0 0 16px; color: var(--muted); }
  #drop { border: 2px dashed var(--line); border-radius: 8px; padding: 28px; text-align: center; cursor: pointer; }
  #drop.over { border-color: #2a7; }
  #status { margin: 12px 0; min-height: 1.5em; }
  #status.error { color: #c33; }
  .panes { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  @media (max-width: 800px) { .panes { grid-template-columns: 1fr; } }
  h2 { font-size: 14px; margin: 0 0 6px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
  pre { white-space: pre-wrap; word-break: break-word; border: 1px solid var(--line); border-radius: 8px; padding: 12px; margin: 0; max-height: 70vh; overflow: auto; font: 13px/1.5 ui-monospace, monospace; }
  mark { border-radius: 3px; padding: 0 2px; color: inherit; background: #fc03; outline: 1px solid #fc0a; }
  mark[data-type="PERSON"], mark[data-type="ORGANIZATION"] { background: #39f3; outline-color: #39fa; }
  mark[data-type="IBAN"], mark[data-type="NAF"], mark[data-type="CONTRIBUTION_ACCOUNT"], mark[data-type="CUPS"] { background: #f633; outline-color: #f66a; }
  mark[data-type="EMAIL"], mark[data-type="PHONE"], mark[data-type="POSTCODE"] { background: #2a73; outline-color: #2a7a; }
  mark.unvalidated { outline-style: dashed; }
  #legend, #downloads { margin: 8px 0; display: flex; flex-wrap: wrap; gap: 8px 16px; font-size: 13px; }
  #notice { margin-top: 16px; color: var(--muted); font-size: 13px; }
  a { color: inherit; }
  [hidden] { display: none; }
</style>
</head>
<body>
<h1>Anonymizer</h1>
<p class="lead">Everything runs on this computer. Drop a .txt, .md or .pdf file.</p>
<div id="drop" tabindex="0" role="button">Drop a document here or click to choose one</div>
<input id="file" type="file" accept=".txt,.md,.pdf" hidden>
<div id="status" role="status"></div>
<section id="result" hidden>
  <div id="legend"></div>
  <div class="panes">
    <div><h2>Original</h2><pre id="original"></pre></div>
    <div><h2>Anonymized</h2><pre id="anonymized"></pre></div>
  </div>
  <div id="downloads"></div>
</section>
<p id="notice">Names and organizations come from a model, and addresses without a label from a list of street kinds and towns; both can miss some. Review the output before sharing it.</p>
<script nonce="${nonce}">
const $ = (id) => document.getElementById(id);
const drop = $("drop"), input = $("file"), status = $("status");

drop.addEventListener("click", () => input.click());
drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") input.click(); });
input.addEventListener("change", () => { if (input.files[0]) send(input.files[0]); });
drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => {
  e.preventDefault();
  drop.classList.remove("over");
  const file = e.dataTransfer.files[0];
  if (file) send(file);
});

function say(text, isError) {
  status.textContent = text;
  status.className = isError ? "error" : "";
}

async function send(file) {
  $("result").hidden = true;
  say("Anonymizing " + file.name + "…", false);
  const body = new FormData();
  body.append("file", file);
  try {
    const response = await fetch("/api/anonymize", { method: "POST", body });
    const data = await response.json();
    if (!response.ok) return say(data.error, true);
    show(data);
  } catch {
    say("The request failed. Is the worker running?", true);
  }
}

function highlight(target, text, entities) {
  target.textContent = "";
  let position = 0;
  for (const entity of entities) {
    if (entity.start > position) target.append(text.slice(position, entity.start));
    const mark = document.createElement("mark");
    mark.dataset.type = entity.type;
    if (!entity.validated) mark.className = "unvalidated";
    mark.title = entity.type + (entity.validated ? "" : " (not validated)");
    mark.textContent = text.slice(entity.start, entity.end);
    target.append(mark);
    position = entity.end;
  }
  target.append(text.slice(position));
}

function show(data) {
  const original = $("original");
  original.textContent = "";
  for (const page of data.pages) {
    if (data.pages.length > 1) original.append("--- page " + page.number + " ---\\n");
    const part = document.createElement("span");
    highlight(part, page.text, data.entities.filter((e) => e.page === page.number));
    original.append(part, "\\n\\n");
  }
  $("anonymized").textContent = data.outputs[0].content;

  const counts = {};
  for (const entity of data.entities) counts[entity.type] = (counts[entity.type] || 0) + 1;
  const summary = Object.entries(counts).map(([type, n]) => type + ": " + n).join(" · ");
  $("legend").textContent = data.entities.length === 0 ? "No personal data found." : summary;

  const downloads = $("downloads");
  downloads.textContent = "";
  for (const output of data.outputs) {
    const link = document.createElement("a");
    link.textContent = output.name;
    link.download = output.name;
    link.href = URL.createObjectURL(new Blob([output.content], { type: "text/plain" }));
    downloads.append(link);
  }
  const blank = data.pagesWithoutText.length > 0
    ? " No text on pages " + data.pagesWithoutText.join(", ") + "."
    : "";
  say(data.name + ": " + data.entities.length + " entities." + blank, false);
  $("result").hidden = false;
}
</script>
</body>
</html>
`;
}
