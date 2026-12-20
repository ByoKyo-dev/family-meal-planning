(() => {
  "use strict";

  const STORAGE_KEY = "family-meal-planner:v1";
  const ASSUMED = ["salt", "pepper", "black pepper", "oil", "olive oil", "vegetable oil", "water"];

  // ---------- helpers ----------
  const $ = (sel) => document.querySelector(sel);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // Normalize an ingredient so "Tomatoes", "tomato " and "tomato" match.
  function key(name) {
    let s = String(name).toLowerCase().trim().replace(/\s+/g, " ");
    if (s.length > 3) {
      if (s.endsWith("ies")) s = s.slice(0, -3) + "y";
      else if (s.endsWith("oes")) s = s.slice(0, -2);
      else if (s.endsWith("ches") || s.endsWith("shes")) s = s.slice(0, -2);
      else if (s.endsWith("s") && !s.endsWith("ss")) s = s.slice(0, -1);
    }
    return s;
  }
  const clean = (s) => String(s).trim().replace(/\s+/g, " ");
  const splitList = (s) => String(s).split(/[,\n]/).map(clean).filter(Boolean);

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else if (v === true) node.setAttribute(k, "");
      else if (v !== false && v != null) node.setAttribute(k, v);
    }
    for (const c of children) if (c != null) node.append(c);
    return node;
  }

  function todayISO() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }
  function daysAgo(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const then = new Date(y, m - 1, d);
    const now = new Date(); now.setHours(0, 0, 0, 0);
    return Math.round((now - then) / 86400000);
  }
  function agoText(iso) {
    const n = daysAgo(iso);
    if (n <= 0) return "today";
    if (n === 1) return "yesterday";
    if (n < 14) return `${n} days ago`;
    if (n < 60) return `${Math.round(n / 7)} weeks ago`;
    return `${Math.round(n / 30)} months ago`;
  }
  function prettyDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  }

  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  // ---------- state ----------
  function starterRecipes() {
    return window.STARTER_RECIPES.map((r) => ({ id: uid(), name: r.name, ingredients: [...r.ingredients], tags: [...(r.tags || [])] }));
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        return { pantry: s.pantry || [], recipes: s.recipes || [], history: s.history || [] };
      }
    } catch (e) { console.warn("Could not read saved data", e); }
    return { pantry: [], recipes: starterRecipes(), history: [] };
  }
  let state = load();
  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function pantryKeys() {
    const set = new Set(ASSUMED.map(key));
    for (const p of state.pantry) set.add(key(p));
    return set;
  }

  function lastMade() {
    const map = new Map();
    for (const h of state.history) {
      const k = key(h.name);
      const prev = map.get(k);
      if (!prev || h.date > prev.date) map.set(k, { date: h.date, count: (prev?.count || 0) + 1 });
      else prev.count++;
    }
    return map;
  }

  function analyze() {
    const have = pantryKeys();
    const made = lastMade();
    return state.recipes.map((r) => {
      const missing = r.ingredients.filter((i) => !have.has(key(i)));
      return { recipe: r, missing, last: made.get(key(r.name)) };
    });
  }

  // ---------- tabs ----------
  let currentView = "meals";
  function show(view) {
    currentView = view;
    document.querySelectorAll(".tabbar [role=tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.view === view)));
    document.querySelectorAll(".view").forEach((v) => (v.hidden = v.id !== `view-${view}`));
    if (location.hash !== `#${view}`) history.replaceState(null, "", `#${view}`);
    render();
    window.scrollTo(0, 0);
  }
  document.querySelectorAll(".tabbar [role=tab]").forEach((b) => b.addEventListener("click", () => show(b.dataset.view)));

  // ---------- meals ----------
  let mealFilter = "ready";
  document.querySelectorAll("#meal-filter .chip").forEach((c) =>
    c.addEventListener("click", () => {
      mealFilter = c.dataset.filter;
      document.querySelectorAll("#meal-filter .chip").forEach((x) => {
        x.classList.toggle("active", x === c);
        x.setAttribute("aria-checked", String(x === c));
      });
      renderMeals();
    })
  );
  $("#meal-search").addEventListener("input", renderMeals);

  function mealCard(a) {
    const { recipe: r, missing, last } = a;
    const missingKeys = new Set(missing.map(key));
    const status = missing.length === 0 ? "ready" : missing.length <= 2 ? "almost" : "far";
    const ingredients = el("ul", { class: "ing" },
      ...r.ingredients.map((i) => el("li", { class: missingKeys.has(key(i)) ? "miss" : "have", text: i }))
    );
    const meta = el("p", { class: "meta" });
    if (missing.length === 0) meta.append(el("span", { class: "badge ok", text: "Ready to make" }));
    else meta.append(el("span", { class: "badge " + (status === "almost" ? "warn" : "no"), text: `Need ${missing.length}` }));
    meta.append(el("span", { class: "last", text: last ? `Last made ${agoText(last.date)} · ${last.count}×` : "Never made" }));
    for (const t of r.tags || []) meta.append(el("span", { class: "tag", text: t }));

    const actions = el("div", { class: "actions" },
      el("button", { class: "btn primary small", type: "button", text: "We made this", onclick: () => logMeal(r.name) }),
      missing.length ? el("button", { class: "btn ghost small", type: "button", text: "Got the missing items", onclick: () => addPantry(missing) }) : null,
      el("button", { class: "btn link small", type: "button", text: "Edit", onclick: () => openRecipe(r) })
    );
    return el("li", { class: `card meal ${status}` }, el("h3", { text: r.name }), meta, ingredients, actions);
  }

  function renderMeals() {
    const all = analyze();
    const ready = all.filter((a) => a.missing.length === 0);
    const almost = all.filter((a) => a.missing.length > 0 && a.missing.length <= 2);
    $("#count-ready").textContent = ready.length;
    $("#count-almost").textContent = almost.length;
    $("#count-all").textContent = all.length;

    let list = mealFilter === "ready" ? ready : mealFilter === "almost" ? almost : all;
    const q = key($("#meal-search").value || "");
    if (q) list = list.filter((a) => key(a.recipe.name).includes(q) || a.recipe.ingredients.some((i) => key(i).includes(q)) || (a.recipe.tags || []).some((t) => key(t).includes(q)));

    // Fewest missing first, then least recently made, then name.
    list = [...list].sort((x, y) =>
      x.missing.length - y.missing.length ||
      (x.last ? x.last.date : "").localeCompare(y.last ? y.last.date : "") ||
      x.recipe.name.localeCompare(y.recipe.name)
    );

    const ul = $("#meal-list");
    ul.replaceChildren(...list.map(mealCard));
    if (!list.length) {
      let msg = "No meals match your search.";
      if (!q && mealFilter === "ready") msg = state.pantry.length ? "Nothing is fully ready yet. Check “Missing 1–2” for close matches." : "Add what's in your kitchen on the Pantry tab to see what you can make.";
      ul.append(el("li", { class: "empty", text: msg }));
    }
  }

  $("#surprise-btn").addEventListener("click", () => {
    const box = $("#surprise");
    const ready = analyze().filter((a) => a.missing.length === 0);
    // Prefer meals not eaten in the last week.
    const fresh = ready.filter((a) => !a.last || daysAgo(a.last.date) >= 7);
    const pool = fresh.length ? fresh : ready;
    box.hidden = false;
    if (!pool.length) {
      box.replaceChildren(el("p", { text: "Nothing is ready to make with what you have. Try adding more to the pantry." }));
      return;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    box.replaceChildren(
      el("p", { class: "muted", text: "How about…" }),
      el("h3", { text: pick.recipe.name }),
      el("p", { class: "muted", text: pick.last ? `Last made ${agoText(pick.last.date)}` : "You haven't logged this one yet" }),
      el("div", { class: "actions" },
        el("button", { class: "btn primary small", type: "button", text: "We made this", onclick: () => { logMeal(pick.recipe.name); box.hidden = true; } }),
        el("button", { class: "btn ghost small", type: "button", text: "Another idea", onclick: () => $("#surprise-btn").click() }),
        el("button", { class: "btn link small", type: "button", text: "Close", onclick: () => (box.hidden = true) })
      )
    );
  });

  function logMeal(name, date = todayISO(), note = "") {
    state.history.push({ id: uid(), name: clean(name), date, note: clean(note) });
    save();
    toast(`Logged ${name} for ${date === todayISO() ? "today" : prettyDate(date)}`);
    render();
  }

  // ---------- recipe editor ----------
  const dlg = $("#recipe-dialog");
  let editing = null;
  function openRecipe(r) {
    editing = r || null;
    $("#recipe-dialog-title").textContent = r ? "Edit meal" : "Add a meal";
    $("#recipe-name").value = r ? r.name : "";
    $("#recipe-ingredients").value = r ? r.ingredients.join(", ") : "";
    $("#recipe-tags").value = r ? (r.tags || []).join(", ") : "";
    $("#recipe-delete").hidden = !r;
    dlg.showModal();
    $("#recipe-name").focus();
  }
  $("#add-recipe-btn").addEventListener("click", () => openRecipe(null));
  $("#recipe-form").addEventListener("submit", (e) => {
    if (e.submitter && e.submitter.value === "cancel") return;
    const name = clean($("#recipe-name").value);
    const ingredients = [...new Map(splitList($("#recipe-ingredients").value).map((i) => [key(i), i.toLowerCase()])).values()];
    const tags = splitList($("#recipe-tags").value).map((t) => t.toLowerCase());
    if (!name || !ingredients.length) { e.preventDefault(); return; }
    if (editing) Object.assign(editing, { name, ingredients, tags });
    else state.recipes.push({ id: uid(), name, ingredients, tags });
    save();
    toast(editing ? "Meal updated" : `Added ${name}`);
    render();
  });
  $("#recipe-delete").addEventListener("click", () => {
    if (!editing) return;
    const removed = editing;
    state.recipes = state.recipes.filter((r) => r !== removed);
    save();
    dlg.close();
    toast(`Deleted ${removed.name}`);
    render();
  });

  // ---------- pantry ----------
  function addPantry(items) {
    const have = new Set(state.pantry.map(key));
    let added = 0;
    for (const raw of items) {
      const item = clean(raw).toLowerCase();
      if (!item || have.has(key(item))) continue;
      have.add(key(item));
      state.pantry.push(item);
      added++;
    }
    if (added) {
      state.pantry.sort((a, b) => a.localeCompare(b));
      save();
      toast(added === 1 ? "Added 1 item" : `Added ${added} items`);
    } else if (items.length) toast("Already in the pantry");
    render();
  }
  function removePantry(item) {
    state.pantry = state.pantry.filter((p) => p !== item);
    save();
    render();
  }
  $("#pantry-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("#pantry-input");
    addPantry(splitList(input.value));
    input.value = "";
    input.focus();
  });
  $("#clear-pantry").addEventListener("click", () => {
    if (!state.pantry.length) return;
    if (!confirm("Remove everything from the pantry list?")) return;
    state.pantry = [];
    save();
    render();
  });

  function renderPantry() {
    const list = $("#pantry-list");
    list.replaceChildren(...state.pantry.map((p) =>
      el("li", {}, el("span", { text: p }),
        el("button", { class: "remove", type: "button", "aria-label": `Remove ${p}`, title: "Used up", text: "×", onclick: () => removePantry(p) }))
    ));
    $("#pantry-count").textContent = state.pantry.length || "";
    $("#pantry-empty").hidden = state.pantry.length > 0;
    $("#clear-pantry").hidden = state.pantry.length === 0;

    const have = new Set(state.pantry.map(key));
    $("#quick-add").replaceChildren(...window.COMMON_ITEMS.filter((i) => !have.has(key(i))).map((i) =>
      el("button", { class: "chip", type: "button", text: "+ " + i, onclick: () => addPantry([i]) })
    ));

    // Autocomplete with every ingredient used by a meal.
    const all = new Map();
    for (const r of state.recipes) for (const i of r.ingredients) if (!have.has(key(i))) all.set(key(i), i);
    $("#ingredient-options").replaceChildren(...[...all.values()].sort().map((i) => el("option", { value: i })));
  }

  // ---------- history ----------
  $("#history-date").value = todayISO();
  $("#history-form").addEventListener("submit", (e) => {
    e.preventDefault();
    logMeal($("#history-meal").value, $("#history-date").value || todayISO(), $("#history-note").value);
    $("#history-meal").value = "";
    $("#history-note").value = "";
    $("#history-date").value = todayISO();
  });

  function renderHistory() {
    $("#meal-options").replaceChildren(...state.recipes.map((r) => r.name).sort().map((n) => el("option", { value: n })));

    const entries = [...state.history].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    $("#history-empty").hidden = entries.length > 0;

    // Stats
    const stats = $("#stats");
    stats.replaceChildren();
    if (entries.length) {
      const counts = new Map();
      for (const h of entries) counts.set(h.name, (counts.get(h.name) || 0) + 1);
      const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
      const last30 = entries.filter((h) => daysAgo(h.date) < 30).length;
      stats.append(
        el("div", { class: "stat" }, el("strong", { text: String(entries.length) }), el("span", { text: "meals logged" })),
        el("div", { class: "stat" }, el("strong", { text: String(last30) }), el("span", { text: "in the last 30 days" })),
        el("div", { class: "stat wide" }, el("span", { text: "Family favorites" }),
          el("ol", {}, ...top.map(([n, c]) => el("li", { text: `${n} (${c}×)` }))))
      );
    }

    // Group by month
    const groups = new Map();
    for (const h of entries) {
      const [y, m] = h.date.split("-").map(Number);
      const label = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(h);
    }
    const out = [];
    for (const [label, items] of groups) {
      out.push(el("h2", { class: "month", text: label }));
      out.push(el("ul", { class: "history" }, ...items.map((h) =>
        el("li", {},
          el("div", {},
            el("strong", { text: h.name }),
            el("span", { class: "muted", text: " · " + prettyDate(h.date) }),
            h.note ? el("div", { class: "note", text: h.note }) : null),
          el("button", { class: "remove", type: "button", "aria-label": `Delete ${h.name} on ${h.date}`, text: "×", onclick: () => {
            state.history = state.history.filter((x) => x.id !== h.id);
            save(); render(); toast("Entry removed");
          } }))
      )));
    }
    $("#history-list").replaceChildren(...out);
  }

  // ---------- backup / reset ----------
  $("#export-btn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ app: "family-meal-planner", version: 1, exported: new Date().toISOString(), ...state }, null, 2)], { type: "application/json" });
    const a = el("a", { href: URL.createObjectURL(blob), download: `meal-planner-backup-${todayISO()}.json` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $("#import-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.pantry) || !Array.isArray(data.recipes) || !Array.isArray(data.history)) throw new Error("bad file");
      const merge = confirm("Merge this backup with what's already here?\n\nOK = merge, Cancel = replace everything with the backup.");
      const str = (v) => typeof v === "string";
      const recipes = data.recipes.filter((r) => r && str(r.name) && Array.isArray(r.ingredients))
        .map((r) => ({ id: str(r.id) ? r.id : uid(), name: clean(r.name), ingredients: r.ingredients.filter(str).map(clean), tags: Array.isArray(r.tags) ? r.tags.filter(str) : [] }));
      const history = data.history.filter((h) => h && str(h.name) && /^\d{4}-\d{2}-\d{2}$/.test(h.date))
        .map((h) => ({ id: str(h.id) ? h.id : uid(), name: clean(h.name), date: h.date, note: str(h.note) ? h.note : "" }));
      const pantry = data.pantry.filter(str).map((p) => clean(p).toLowerCase());
      if (merge) {
        const names = new Set(state.recipes.map((r) => key(r.name)));
        state.recipes.push(...recipes.filter((r) => !names.has(key(r.name))));
        const ids = new Set(state.history.map((h) => h.id));
        state.history.push(...history.filter((h) => !ids.has(h.id)));
        save();
        addPantry(pantry);
      } else {
        state = { pantry, recipes, history };
        save();
        render();
      }
      toast("Backup imported");
    } catch (err) {
      console.warn(err);
      toast("That file doesn't look like a meal planner backup");
    }
  });
  $("#restore-recipes").addEventListener("click", () => {
    const names = new Set(state.recipes.map((r) => key(r.name)));
    const add = starterRecipes().filter((r) => !names.has(key(r.name)));
    state.recipes.push(...add);
    save(); render();
    toast(add.length ? `Restored ${add.length} meals` : "All starter meals are already here");
  });
  $("#reset-all").addEventListener("click", () => {
    if (!confirm("Erase your pantry, meals and history on this device? This can't be undone.")) return;
    localStorage.removeItem(STORAGE_KEY);
    state = load();
    render();
    toast("Everything erased");
  });

  // ---------- render ----------
  function render() {
    const ready = analyze().filter((a) => a.missing.length === 0).length;
    $("#summary").textContent = `${state.pantry.length} item${state.pantry.length === 1 ? "" : "s"} in the kitchen · ${ready} meal${ready === 1 ? "" : "s"} ready`;
    if (currentView === "meals") renderMeals();
    if (currentView === "pantry") renderPantry();
    if (currentView === "history") renderHistory();
  }

  const start = location.hash.slice(1);
  show(["meals", "pantry", "history", "more"].includes(start) ? start : state.pantry.length ? "meals" : "pantry");

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("Service worker not registered", e));
  }
})();
