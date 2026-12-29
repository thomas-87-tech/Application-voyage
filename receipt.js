// Lecture d'un ticket en photo, dans le navigateur (Tesseract.js). La photo n'est ni envoyée ni conservée.
function parseReceipt(text) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const amountsIn = (line) => [...line.matchAll(/(\d{1,3}(?:[ .]\d{3})+|\d+)\s?[,.]\s?(\d{2})(?![\d./-])/g)]
    .map((m) => Number(`${m[1].replace(/[ .]/g, "")}.${m[2]}`));

  const totals = lines
    .filter((l) => /total|ttc|[àa] payer|montant|amount/i.test(l) && !/sous.?total|total\s*h\.?t|tva/i.test(l))
    .flatMap(amountsIn);
  const all = lines.filter((l) => !/esp[eè]ces|rendu/i.test(l)).flatMap(amountsIn);
  const candidates = totals.length ? totals : all;
  const amount = candidates.length ? Math.max(...candidates) : null;

  let date = "";
  const m = text.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2}|\d{2})\b/);
  if (m) {
    const [, d, mo, y] = m;
    const iso = `${y.length === 2 ? "20" + y : y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    const check = new Date(`${iso}T00:00:00Z`);
    if (!Number.isNaN(check.getTime()) && check.toISOString().startsWith(iso)) date = iso;
  }
  if (!date) date = (text.match(/\b20\d{2}-\d{2}-\d{2}\b/) || [""])[0];

  const rules = [
    ["Logement", /h[oô]tel|auberge|hostel|nuit[ée]e|chambre|camping|airbnb/i],
    ["Transport", /taxi|uber|sncf|train|m[ée]tro|\bbus\b|p[ée]age|carburant|gazole|sp9[58]|station|parking|a[ée]roport|billet/i],
    ["Visite", /mus[ée]e|museum|entr[ée]e|visite|ch[âa]teau|exposition|admission/i],
    ["Repas", /restaurant|brasserie|caf[ée]|\bbar\b|boulangerie|pizz|menu|couvert|supermarch|carrefour|leclerc|lidl/i]
  ];
  const category = (rules.find(([, re]) => re.test(text)) || ["Autre"])[0];
  const label = (lines.find((l) => (l.match(/\p{L}/gu) || []).length >= 3) || "Ticket").slice(0, 60);
  return { amount, date, category, label };
}

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
    script.onload = resolve;
    script.onerror = () => { script.remove(); reject(new Error("réseau")); };
    document.head.append(script);
  });
}

if (typeof document !== "undefined") {
  document.getElementById("receipt-file").addEventListener("change", async (event) => {
    const input = event.target;
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    const status = document.getElementById("receipt-status");
    const form = document.getElementById("expense-form");
    input.disabled = true;
    status.textContent = "Lecture du ticket… (plus long la première fois)";
    let worker;
    try {
      await loadTesseract();
      worker = await Tesseract.createWorker("fra");
      const { data } = await worker.recognize(file);
      if (!data.text.trim()) throw new Error("vide");
      const found = parseReceipt(data.text);
      cancelEdit();
      form.date.value = found.date;
      form.label.value = found.label;
      form.category.value = found.category;
      form.amount.value = found.amount === null ? "" : found.amount.toFixed(2).replace(".", ",");
      const missing = [!found.date && "la date", found.amount === null && "le montant"].filter(Boolean);
      status.textContent = (missing.length ? `Non trouvé : ${missing.join(" et ")}. ` : "") +
        "Vérifiez les champs (en euros), puis cliquez sur « Ajouter ».";
    } catch {
      status.textContent = "Lecture impossible. Essayez une photo nette et bien éclairée (JPG ou PNG).";
    } finally {
      if (worker) await worker.terminate();
      input.disabled = false;
    }
  });
}
if (typeof module !== "undefined") module.exports = { parseReceipt };
