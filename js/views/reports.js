/** Shopping list, expiry report, activity, CSV export, settings and backup. */
import { esc, segmented } from "../lib/dom.js";
import { LOCS, locName } from "../config.js";
import { fmtQty, orderText } from "../core/inv.js";
import { fmtDM, fmtShort, todayKey } from "../lib/dates.js";
import { downloadBlob } from "../export/download.js";
import { expText } from "./common.js";

const csv = (rows) => rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
const LABEL = { in: "Received", move: "Moved", used: "Used", waste: "Wasted", expired: "Expired", count: "Counted" };

export function createReportsView(ctx) {
  const { inv, store, els } = ctx;

  function groups() {
    const g = {};
    for (const x of inv.lowList()) (g[x.it.supplier || "No supplier set"] ||= []).push(x);
    return g;
  }
  function shoppingText() {
    const g = groups();
    const body = Object.entries(g).map(([s, xs]) => `${s}\n${xs.map((x) => `- ${x.it.name}: ${orderText(x.it, x.need)} (have ${x.st.total} ${x.it.unit}${x.it.min ? `, alert at ${x.it.min}` : ""})`).join("\n")}`).join("\n\n");
    return `Shopping list ${fmtShort(todayKey())}\n\n${body || "Nothing to buy."}`;
  }
  function stockCsv() {
    const head = ["Item", "Category", "Unit", "Total", ...LOCS.map((l) => l.name), "Alert at", "Restock to", "Supplier", "Next expiry"];
    return csv([head, ...inv.items().map((it) => { const s = inv.status(it); return [it.name, it.cat, it.unit, s.total, ...LOCS.map((l) => s.locs[l.id]), it.min || "", it.max || "", it.supplier, s.exp]; })]);
  }
  function actLine(m) {
    const where = m.type === "move" ? `${locName(m.from)} to ${locName(m.to)}` : locName(m.loc);
    const q = m.type === "count" ? `${m.qty > 0 ? "+" : ""}${m.qty}` : m.qty;
    return `<div class="inv-li"><span>${LABEL[m.type] || m.type} ${esc(q)} ${esc(m.it.unit)} ${esc(m.it.name)}<small class="inv-sub">${esc(where)}${m.note ? ", " + esc(m.note) : ""}</small></span><span class="inv-li__r"><small>${esc(fmtDM(m.day))}</small></span></div>`;
  }

  function mount() {
    els.bar.innerHTML = "";
    els.controls.innerHTML = "";
    const g = groups(), exp = inv.expiryList(), act = inv.activity(25), s = store.data.settings;
    const shop = Object.entries(g).map(([sup, xs]) => `<h3 class="inv-sec__t">${esc(sup)}</h3>${xs.map((x) => `<div class="inv-li"><span>${esc(x.it.name)}<small class="inv-sub">have ${esc(fmtQty(x.it, x.st.total, false))}${x.it.min ? `, alert at ${x.it.min}` : ""}</small></span><span class="inv-li__r">${esc(orderText(x.it, x.need))}</span></div>`).join("")}`).join("");
    els.body.innerHTML = `
      <section class="inv-card"><h2>Shopping list</h2>${shop || `<p class="inv-help">Nothing is below its alert level. Items only appear here once they have a low-stock level.</p>`}
        <div class="inv-actions"><button type="button" class="inv-btn inv-btn--sm" data-act="copy">Copy list</button><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="shop-csv">Download CSV</button></div></section>
      <section class="inv-card"><h2>Expired and expiring</h2>${exp.length ? exp.map((x) => `<div class="inv-li"><span>${esc(x.it.name)}<small class="inv-sub">${esc(locName(x.b.loc))}, ${esc(fmtQty(x.it, x.b.qty, false))}</small></span><span class="inv-li__r ${x.days < 0 ? "is-bad" : ""}">${esc(expText(x.b.exp, x.days))}</span></div>`).join("") : `<p class="inv-help">Nothing is close to expiry. Dates are added when you receive stock.</p>`}
        ${exp.some((x) => x.days < 0) ? `<div class="inv-actions"><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="discard">Throw out all expired</button></div>` : ""}</section>
      <section class="inv-card"><h2>Stock on hand</h2><p class="inv-help">Every item with totals per place, for a spreadsheet.</p><div class="inv-actions"><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="stock-csv">Download CSV</button></div></section>
      <details class="inv-card inv-fold"><summary>Recent activity</summary>${act.length ? act.map(actLine).join("") : `<p class="inv-help">Nothing yet.</p>`}</details>
      <details class="inv-card inv-fold"><summary>Settings and backup</summary>
        <p class="inv-help">Theme</p>${segmented([{ value: "auto", label: "Auto" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }], s.theme, "theme-set", "Theme")}
        <label class="inv-lbl inv-lbl--top"><span>Warn about expiry this many days ahead</span><select class="inv-sel" id="inv-warn">${[1, 2, 3, 5, 7, 14].map((n) => `<option ${n === Number(s.warnDays) ? "selected" : ""}>${n}</option>`).join("")}</select></label>
        <p class="inv-help inv-help--top">Data is stored in this browser only. Save a backup now and then.</p>
        <div class="inv-actions"><button type="button" class="inv-btn inv-btn--ghost" data-act="backup">Save backup</button><label class="inv-btn inv-btn--ghost">Restore backup<input type="file" id="inv-restore" accept=".json,application/json" hidden></label></div></details>`;
  }

  async function onClick(e) {
    const th = e.target.closest("[data-theme-set]");
    if (th) {
      store.data.settings.theme = th.dataset.themeSet;
      store.touch();
      ctx.applyTheme();
      els.body.querySelectorAll("[data-theme-set]").forEach((b) => b.setAttribute("aria-pressed", b === th));
      return;
    }
    const t = e.target.closest("[data-act]");
    if (!t) return;
    switch (t.dataset.act) {
      case "copy":
        try { await navigator.clipboard.writeText(shoppingText()); ctx.toast("Copied."); } catch { ctx.toast("Could not copy. Use the CSV instead."); }
        break;
      case "shop-csv":
        downloadBlob(`shopping_${todayKey()}.csv`, new Blob([csv([["Supplier", "Item", "Order", "Have", "Unit"], ...Object.entries(groups()).flatMap(([sup, xs]) => xs.map((x) => [sup, x.it.name, orderText(x.it, x.need), x.st.total, x.it.unit]))])], { type: "text/csv" }));
        break;
      case "stock-csv":
        downloadBlob(`stock_${todayKey()}.csv`, new Blob([stockCsv()], { type: "text/csv" }));
        break;
      case "discard": {
        if (!confirm("Remove every expired batch from stock? It is logged as expired.")) return;
        ctx.toast(`${inv.discardExpired()} expired batches removed.`);
        mount();
        break;
      }
      case "backup":
        downloadBlob(`inventory_backup_${todayKey()}.json`, new Blob([store.exportJSON()], { type: "application/json" }));
        break;
    }
  }
  function onChange(e) {
    const el = e.target;
    if (el.id === "inv-warn") { store.data.settings.warnDays = Number(el.value); store.touch(); }
    else if (el.id === "inv-restore" && el.files[0]) {
      const fr = new FileReader();
      fr.onload = () => {
        try { store.replace(JSON.parse(fr.result)); ctx.applyTheme(); mount(); ctx.toast("Backup restored."); }
        catch { ctx.toast("That file is not a valid backup for this version."); }
      };
      fr.readAsText(el.files[0]);
    }
  }
  return { mount, onClick, onChange };
}
