const STORAGE_KEY = "carnet-de-voyage-v1";

const SUGGESTED = {
  avant: [
    "Passeport ou carte d’identité valides",
    "Billets de transport",
    "Hébergement réservé",
    "Assurance voyage",
    "Carte bancaire et un peu d’espèces",
    "Médicaments et ordonnances",
    "Adaptateur de prise",
    "Copies des documents importants"
  ],
  pendant: [
    "Confirmer le logement du soir",
    "Noter les dépenses du jour",
    "Garder les documents hors ligne",
    "Prévoir le trajet du lendemain"
  ],
  apres: [
    "Rassembler les photos",
    "Noter trois meilleurs moments",
    "Faire le total des dépenses",
    "Lister ce qu’on referait"
  ]
};

const state = load();
let editingExpense = null;

document.querySelectorAll(".phase").forEach((button) => {
  button.addEventListener("click", () => setPhase(button.dataset.phase));
});

document.getElementById("trip-form").addEventListener("input", onTripInput);
document.getElementById("replay-form").addEventListener("input", onTripInput);

document.querySelectorAll("form.adder[data-list='tasks']").forEach((form) => {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const label = form.label.value.trim();
    if (!label) return;
    state.tasks.push({ id: uid(), phase: form.dataset.phase, label, done: false });
    form.reset();
    persist();
    render();
  });
});

document.getElementById("booking-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  state.bookings.push({
    id: uid(),
    type: form.type.value,
    name: form.name.value.trim(),
    date: form.date.value,
    reference: form.reference.value.trim(),
    amount: form.amount.value.trim()
  });
  form.reset();
  persist();
  render();
});

document.getElementById("day-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  state.days.push({
    id: uid(),
    date: form.date.value,
    place: form.place.value.trim(),
    plan: form.plan.value.trim(),
    journal: form.journal.value.trim()
  });
  form.reset();
  persist();
  render();
});

document.getElementById("expense-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const expense = {
    id: editingExpense || uid(),
    date: form.date.value,
    label: form.label.value.trim(),
    category: form.category.value,
    amount: form.amount.value.trim()
  };
  const index = state.expenses.findIndex((item) => item.id === expense.id);
  if (index >= 0) state.expenses[index] = expense;
  else state.expenses.push(expense);
  cancelEdit();
  persist();
  render();
});

document.getElementById("expense-cancel").addEventListener("click", cancelEdit);

function editExpense(id) {
  const item = state.expenses.find((expense) => expense.id === id);
  if (!item) return;
  const form = document.getElementById("expense-form");
  editingExpense = id;
  ["date", "label", "category", "amount"].forEach((key) => { form[key].value = item[key]; });
  form.querySelector("[type='submit']").textContent = "Enregistrer";
  document.getElementById("expense-cancel").hidden = false;
  form.label.focus();
}

function cancelEdit() {
  const form = document.getElementById("expense-form");
  editingExpense = null;
  form.reset();
  form.querySelector("[type='submit']").textContent = "Ajouter";
  document.getElementById("expense-cancel").hidden = true;
}

document.getElementById("contact-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  state.contacts.push({
    id: uid(),
    name: form.name.value.trim(),
    role: form.role.value.trim(),
    phone: form.phone.value.trim()
  });
  form.reset();
  persist();
  render();
});

document.getElementById("memory-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  state.memories.push({
    id: uid(),
    title: form.title.value.trim(),
    date: form.date.value,
    place: form.place.value.trim(),
    text: form.text.value.trim()
  });
  form.reset();
  persist();
  render();
});

document.body.addEventListener("click", (event) => {
  const seed = event.target.closest("[data-action='seed']");
  if (seed) {
    addSuggested(seed.dataset.phase);
    return;
  }
  const edit = event.target.closest("[data-action='edit-expense']");
  if (edit) {
    editExpense(edit.dataset.id);
    return;
  }
  const remove = event.target.closest("[data-action='delete']");
  if (!remove) return;
  const list = state[remove.dataset.list];
  const index = list.findIndex((item) => item.id === remove.dataset.id);
  if (index >= 0) list.splice(index, 1);
  if (remove.dataset.id === editingExpense) cancelEdit();
  persist();
  render();
});

document.body.addEventListener("change", (event) => {
  const box = event.target.closest("[data-action='toggle-task']");
  if (!box) return;
  const task = state.tasks.find((item) => item.id === box.dataset.id);
  if (task) task.done = box.checked;
  persist();
  render();
});

document.getElementById("export-btn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "carnet-de-voyage.json";
  link.click();
  URL.revokeObjectURL(link.href);
});

document.getElementById("import-file").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data || typeof data.trip !== "object" || !Array.isArray(data.tasks)) {
      throw new Error("format");
    }
    if (!window.confirm("Remplacer le carnet actuel par cette copie ?")) return;
    cancelEdit();
    Object.assign(state, emptyState(), data);
    state.trip = { ...emptyState().trip, ...data.trip };
    persist();
    fillTrip();
    setPhase(state.phase || "avant");
    render();
  } catch {
    window.alert("Ce fichier n’est pas un carnet de voyage.");
  }
});

fillTrip();
setPhase(state.phase || "avant");
render();

function onTripInput(event) {
  const field = event.target.closest("[data-key]");
  if (!field) return;
  state.trip[field.dataset.key] = field.value;
  persist();
  renderHeader();
  renderSummary();
  renderBilan();
  window.renderPlaces?.();
}

function addSuggested(phase) {
  const existing = new Set(state.tasks.filter((task) => task.phase === phase).map((task) => task.label));
  SUGGESTED[phase].forEach((label) => {
    if (!existing.has(label)) state.tasks.push({ id: uid(), phase, label, done: false });
  });
  persist();
  render();
}

function setPhase(phase) {
  state.phase = phase;
  document.body.dataset.phase = phase;
  document.querySelectorAll(".phase").forEach((button) => {
    const active = button.dataset.phase === phase;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  document.querySelectorAll("[data-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.panel !== phase;
  });
  persist();
}

function render() {
  renderHeader();
  renderSummary();
  renderTasks("avant");
  renderTasks("pendant");
  renderTasks("apres");
  renderBookings();
  renderDays();
  renderExpenses();
  renderContacts();
  renderMemories();
  renderBilan();
  window.renderPlaces?.();
}

function renderHeader() {
  const trip = state.trip;
  document.getElementById("trip-title").textContent = trip.title.trim() || "Nouveau voyage";
  const dates = [formatDate(trip.start), formatDate(trip.end)].filter(Boolean).join(" → ");
  const bits = [trip.destination.trim(), dates].filter(Boolean);
  document.getElementById("trip-subtitle").textContent = bits.join(" · ") || "Destination et dates à préciser";
}

function renderSummary() {
  const tripTasks = state.tasks.filter((task) => task.phase === "avant");
  const done = tripTasks.filter((task) => task.done).length;
  const spent = sumAmounts(state.expenses) + sumAmounts(state.bookings);
  const budget = numberValue(state.trip.budget);
  const ratio = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
  document.getElementById("summary").innerHTML = `
    <div class="stat"><span>Durée</span><strong>${durationLabel()}</strong></div>
    <div class="stat"><span>Budget prévu</span><strong>${budget ? formatMoney(budget) : "—"}</strong></div>
    <div class="stat"><span>Déjà engagé</span><strong>${formatMoney(spent)}</strong>${budget ? `<div class="meter"><i style="width:${ratio}%"></i></div>` : ""}</div>
    <div class="stat"><span>Préparation</span><strong>${tripTasks.length ? `${done}/${tripTasks.length}` : "—"}</strong></div>
  `;
}

function renderTasks(phase) {
  const tasks = state.tasks.filter((task) => task.phase === phase);
  const host = document.getElementById(`tasks-${phase}`);
  host.innerHTML = tasks.length
    ? tasks.map((task) => `
      <li class="check-row${task.done ? " is-done" : ""}">
        <label>
          <input type="checkbox" data-action="toggle-task" data-id="${esc(task.id)}"${task.done ? " checked" : ""}>
          <span>${esc(task.label)}</span>
        </label>
        <button type="button" class="ghost" data-action="delete" data-list="tasks" data-id="${esc(task.id)}">Retirer</button>
      </li>
    `).join("")
    : `<li class="empty">Aucun point pour l’instant.</li>`;
}

function renderBookings() {
  document.getElementById("bookings").innerHTML = state.bookings.length
    ? [...state.bookings].sort(byDate).map((item) => `
      <li class="item">
        <div>
          <div class="item-title">${esc(item.type)} · ${esc(item.name)}</div>
          <p>${[formatDate(item.date), item.reference, item.amount ? formatMoney(numberValue(item.amount)) : ""].filter(Boolean).map(esc).join(" · ")}</p>
        </div>
        ${removeButton("bookings", item.id)}
      </li>
    `).join("")
    : `<li class="empty">Aucune réservation pour l’instant.</li>`;
}

function renderDays() {
  document.getElementById("days").innerHTML = state.days.length
    ? [...state.days].sort(byDate).map((item) => `
      <li class="item">
        <div>
          <div class="item-title">${esc(formatDate(item.date) || "Journée")} ${item.place ? `· ${esc(item.place)}` : ""}</div>
          ${item.plan ? `<p>${esc(item.plan)}</p>` : ""}
          ${item.journal ? `<p>${esc(item.journal)}</p>` : ""}
        </div>
        ${removeButton("days", item.id)}
      </li>
    `).join("")
    : `<li class="empty">Aucune journée notée.</li>`;
}

function renderExpenses() {
  const total = sumAmounts(state.expenses);
  const rows = state.expenses.length
    ? [...state.expenses].sort(byDate).map((item) => `
      <li class="item">
        <div>
          <div class="item-title">${esc(item.label)}</div>
          <p>${[formatDate(item.date), item.category, formatMoney(numberValue(item.amount))].filter(Boolean).map(esc).join(" · ")}</p>
        </div>
        <div class="row-actions">
          <button type="button" class="ghost" data-action="edit-expense" data-id="${esc(item.id)}">Modifier</button>
          ${removeButton("expenses", item.id)}
        </div>
      </li>
    `).join("")
    : `<li class="empty">Aucune dépense notée.</li>`;
  document.getElementById("expenses").innerHTML = rows + (state.expenses.length ? `<li class="item"><div class="item-title">Total sur place</div><strong>${esc(formatMoney(total))}</strong></li>` : "");
}

function renderContacts() {
  document.getElementById("contacts").innerHTML = state.contacts.length
    ? state.contacts.map((item) => `
      <li class="item">
        <div>
          <div class="item-title">${esc(item.name)}</div>
          <p>${[item.role, item.phone].filter(Boolean).map(esc).join(" · ")}</p>
        </div>
        ${removeButton("contacts", item.id)}
      </li>
    `).join("")
    : `<li class="empty">Aucun contact.</li>`;
}

function renderMemories() {
  document.getElementById("memories").innerHTML = state.memories.length
    ? [...state.memories].sort(byDate).map((item) => `
      <li class="item">
        <div>
          <div class="item-title">${esc(item.title)}</div>
          <p>${[formatDate(item.date), item.place].filter(Boolean).map(esc).join(" · ")}</p>
          <p>${esc(item.text)}</p>
        </div>
        ${removeButton("memories", item.id)}
      </li>
    `).join("")
    : `<li class="empty">Aucun souvenir gardé.</li>`;
}

function renderBilan() {
  const lines = [
    ["Jours", durationLabel()],
    ["Réservations", formatMoney(sumAmounts(state.bookings))],
    ["Dépenses sur place", formatMoney(sumAmounts(state.expenses))],
    ["Total engagé", formatMoney(sumAmounts(state.bookings) + sumAmounts(state.expenses))],
    ["Souvenirs", String(state.memories.length)]
  ];
  document.getElementById("bilan").innerHTML = lines.map(([label, value]) => `<div><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join("");
}

function removeButton(list, id) {
  return `<button type="button" class="ghost" data-action="delete" data-list="${list}" data-id="${esc(id)}">Retirer</button>`;
}

function fillTrip() {
  document.querySelectorAll("[data-key]").forEach((field) => {
    field.value = state.trip[field.dataset.key] || "";
  });
}

function durationLabel() {
  if (!state.trip.start || !state.trip.end) return "—";
  const start = new Date(`${state.trip.start}T00:00:00`);
  const end = new Date(`${state.trip.end}T00:00:00`);
  const days = Math.round((end - start) / 86400000) + 1;
  if (!Number.isFinite(days) || days <= 0) return "—";
  return days === 1 ? "1 jour" : `${days} jours`;
}

function formatDate(iso) {
  if (!iso) return "";
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

function formatMoney(value) {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(value || 0);
}

function numberValue(raw) {
  let text = String(raw ?? "");
  if (text.includes(",")) text = text.replace(/\./g, "");
  const value = Number(text.replace(",", ".").replace(/[^\d.-]/g, ""));
  return Number.isFinite(value) ? value : 0;
}

function sumAmounts(items) {
  return items.reduce((total, item) => total + numberValue(item.amount), 0);
}

function byDate(a, b) {
  return String(a.date).localeCompare(String(b.date));
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function load() {
  const blank = emptyState();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!saved || typeof saved !== "object") return blank;
    return {
      ...blank,
      ...saved,
      trip: { ...blank.trip, ...(saved.trip || {}) },
      tasks: Array.isArray(saved.tasks) ? saved.tasks : [],
      bookings: Array.isArray(saved.bookings) ? saved.bookings : [],
      days: Array.isArray(saved.days) ? saved.days : [],
      expenses: Array.isArray(saved.expenses) ? saved.expenses : [],
      memories: Array.isArray(saved.memories) ? saved.memories : [],
      contacts: Array.isArray(saved.contacts) ? saved.contacts : [],
      places: Array.isArray(saved.places) ? saved.places : []
    };
  } catch {
    return blank;
  }
}

function emptyState() {
  return {
    phase: "avant",
    trip: {
      title: "",
      destination: "",
      start: "",
      end: "",
      travelers: "",
      budget: "",
      prepNotes: "",
      replayNotes: ""
    },
    tasks: [],
    bookings: [],
    days: [],
    expenses: [],
    memories: [],
    contacts: [],
    places: []
  };
}

function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}
