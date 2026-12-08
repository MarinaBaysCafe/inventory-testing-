import { fmtDM, relDays } from "../lib/dates.js";

export const pills = (st) =>
  (st.level === "out" ? `<span class="inv-pill inv-pill--bad">Out</span>` : st.level === "low" ? `<span class="inv-pill inv-pill--warn">Low</span>` : "") +
  (st.expiry === "expired" ? `<span class="inv-pill inv-pill--bad">Expired</span>` : st.expiry === "soon" ? `<span class="inv-pill inv-pill--warn">Expires soon</span>` : "");

export const expText = (exp, days) => `${fmtDM(exp)}, ${relDays(days)}`;
