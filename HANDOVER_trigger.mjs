/**
 * Dispara uma Server Action do Next.js sem browser, replicando o fallback
 * sem JavaScript: busca a página, extrai os <input> escondidos do formulário
 * pretendido (incluindo os IDs de ação do React) e reenvia-os como multipart.
 *
 * Um `curl` normal não funciona: os formulários usam multipart/form-data e o
 * React embute a identidade da ação em campos escondidos ($ACTION_ID_… para
 * actions simples, $ACTION_REF_/$ACTION_KEY para as ligadas a useActionState).
 *
 * Uso:
 *   node HANDOVER_trigger.mjs "http://localhost:3000/?store=store-downtown&week=2026-07-06" magic_button
 *   node HANDOVER_trigger.mjs "http://localhost:3000/?store=store-downtown&week=2026-07-06" publish
 *
 * O segundo argumento é uma substring que identifica o formulário certo
 * (ex.: o nome do ícone Material Symbols do respetivo botão).
 */
const url = process.argv[2];
const formLabel = process.argv[3] ?? "magic_button";

if (!url) {
  console.error("uso: node HANDOVER_trigger.mjs <url> [substring-do-formulario]");
  process.exit(1);
}

const page = await fetch(url).then((r) => r.text());
const forms = page.match(/<form[\s\S]*?<\/form>/g) ?? [];
const form = forms.find((f) => f.includes(formLabel));
if (!form) throw new Error(`nenhum formulário contém "${formLabel}"`);

const body = new FormData();
for (const input of form.match(/<input[^>]*>/g) ?? []) {
  const name = input.match(/name="([^"]*)"/)?.[1];
  if (!name) continue;
  const raw = input.match(/value="([^"]*)"/)?.[1] ?? "";
  const value = raw
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
  body.append(name, value);
}
console.log("campos enviados:", [...body.keys()].join(", "));

const response = await fetch(url, { method: "POST", body });
console.log("status:", response.status);

// A resposta RSC devolve o valor de retorno da action; extraímos o que interessa.
const text = await response.text();
for (const key of ["Schedule generated", "Unpublish", "coveragePercent", "gaps", "ok"]) {
  const hit = text.match(new RegExp(`.{0,80}${key}.{0,140}`));
  if (hit) console.log("»", hit[0].replaceAll("&quot;", '"'));
}
