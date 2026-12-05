# AI Usage Log: StockFlow

>  **Project:** StockFlow – Smart Inventory & Order Management System
> **AI tool used:** Claude (Anthropic) for architecture, code generation and review. Browser DevTools for testing.

## Summary

I used AI as a pair programmer, not as a replacement for understanding. The workflow was:

1. **Plan:** ask the AI for an architecture and a 5-commit plan.
2. **Generate:** ask for one module at a time with explicit business rules.
3. **Read:** go through every file .
4. **Test:** run a commit-wise test checklist in the browser and the console. The AI had not run the code in a browser, so everything was unverified until I tested it.
5. **Fix:** report problems back to the AI, review its fix, and apply it myself.

---

## 1. Prompts used

| # | Prompt (summarised) | Purpose | Outcome |
|---|---|---|---|
| 1 | "Build the StockFlow assessment using only HTML, CSS, vanilla JS and LocalStorage. Plan a 5-commit structure and a file tree. Keep business logic separate from DOM code." | Architecture | Three layers: `storage` → `services` (rules) → `views` (UI). Plain `<script>` tags instead of ES modules so it works from `file://` and GitHub Pages. |
| 2 | "Write product validation: unique SKU (case-insensitive, ignoring the product being edited), price > 0, integer stock ≥ 0, integer threshold ≥ 0. Return field-level errors." | Product management | `Products.validate()` returns `{ errors, clean }`. Errors map onto the form fields. |
| 3 | "Implement order creation that checks stock for ALL lines before deducting anything, merges duplicate product lines, and is all-or-nothing." | Order rule 1 and 2 | `Orders.create()` validates every line first and only then deducts stock. |
| 4 | "Implement order cancellation that restores stock exactly once, even if called repeatedly, from the UI or the console." | Order rules 3 and 4 | `Orders.cancel()` with a double guard (`status === 'Cancelled'` and a `stockRestored` flag). |
| 5 | "Make stock impossible to make negative. Where should this rule live so no code path can bypass it?" | Inventory rule | A single `changeStock()` choke point that throws if `after < 0`. |
| 6 | "Create a Promise-based confirmation dialog using the native `<dialog>` element that resolves `false` on Esc." | Destructive-action confirmation | `UI.confirm()`, used with `await`. |
| 7 | "Write a CSV parser that handles quoted fields, embedded commas and CRLF, and a CSV exporter that prevents spreadsheet formula injection." | Bonus: CSV import/export | `parseCSV()` state machine and `toCSV()` that prefixes `'` to cells starting with `= + - @`. |
| 8 | "Make the layout responsive for desktop, tablet and mobile with an off-canvas sidebar and scrollable tables, and add dark mode using CSS variables." | UI/UX and bonus | Media queries at 900px and 560px, and a `[data-theme="dark"]` variable set. |
| 9 | "Give me test cases for each commit, including console tests for the business rules." | Verification | A commit-wise checklist, including calling services from the console twice to prove idempotency. |
| 10 | "Loading, empty and error/success states don't seem to be implemented. Check and fix." | Review and bug fix | Found that loading only appeared on first load. Added per-route loading, global error handling and a CSV import message. |

---

## 2. AI-generated code I used

### a) Single choke point for stock changes (`js/services/core.js`)

```js
function changeStock(p, delta, reason, source) {
  const before = p.stock, after = before + delta;
  if (after < 0) throw new Error(`Stock for "${p.name}" cannot go below zero.`);
  p.stock = after; p.updatedAt = nowISO();
  recordStock(p, delta >= 0 ? 'increase' : 'decrease', Math.abs(delta), before, after, reason, source);
}
```

Manual adjustments, order creation and cancellation all call this one function. That is why stock can never go negative and why every movement appears in the history.

### b) Idempotent cancellation (`js/services/orders.js`)

```js
cancel(id) {
  const o = Orders.get(id);
  if (!o) return fail('Order not found.');
  if (o.status === 'Cancelled' || o.stockRestored) return fail('This order is already cancelled. Stock was already restored.');
  if (o.status === 'Completed') return fail('Completed orders cannot be cancelled.');
  o.items.forEach(i => { const p = Products.get(i.productId); if (p) changeStock(p, i.quantity, `Order ${o.id} cancelled`, 'cancel'); });
  o.stockRestored = true; o.status = 'Cancelled';
  ...
}
```

### c) All-or-nothing order creation (`Orders.create`)

Duplicate lines are merged with a `Map`, every line is checked against stock, and stock is deducted only after all checks pass.

### d) Number parsing helper (`toNum`)

```js
const toNum = v => { const s = String(v ?? '').trim(); return s === '' ? NaN : Number(s); };
```

This avoids the `Number('') === 0` trap, where an empty field would pass validation as a valid `0`.

### e) Promise-based confirm dialog (`js/ui.js`)

```js
d.onclose = () => resolve(result);   // fires on Confirm, Cancel and Esc
```

### f) Per-route loading state with a stale-render guard (`js/app.js`)

```js
const token = ++renderToken;
view.innerHTML = UI.loading(`Loading ${routes[r]}…`);
setTimeout(() => { if (token !== renderToken) return; v.render(view); }, 300);
```

---

## 3. Modifications I made to AI-generated code

| Area | AI's original | My change | Why |
|---|---|---|---|
| Product edit form | Stock was an editable field | Stock is disabled when editing; it only changes via Inventory or Orders | Otherwise stock could change with no history entry, which breaks the audit trail. |
| Order items | Could have referenced the live product | Each order item stores a snapshot (name, SKU, price, quantity) | Editing a price later must not rewrite old orders or revenue. |
| Product deletion | Allowed always | Blocked if the product is in a Pending or Processing order | Prevents orders that point to a missing product. |
| Order statuses | Free movement between statuses | Explicit transition map; Completed and Cancelled are final | Meets "Completed can't go back to Pending" and keeps cancellation safe. |
| Revenue definition | Not specified | Revenue counts **Completed** orders only; top-sellers exclude Cancelled | Pending and cancelled orders are not real income. Documented in the README. |
| Loading state | Spinner only on first page load, 350 ms | Spinner on every page change, with a stale-render guard | See section 5. |
| Error handling | Errors handled only where the AI added `try/catch` | Added global `error` and `unhandledrejection` handlers that show a toast | Uncaught failures (e.g. LocalStorage full) must never fail silently. |
| CSV import | No feedback while the file was read | Added an info toast "Reading file…" | Gives the user feedback during the import. |
| <add your own> | <what the AI wrote> | <what you changed> | <why> |

---

## 4. How I tested the generated code

I never trusted the code until I had run it. Testing was done per commit, before committing.

| Method | What I checked |
|---|---|
| **Commit-wise manual checklist** (about 90 cases) | Validation, CRUD, search, filter, sort, stock adjustments, order flows, dashboard numbers, responsive layout, dark mode. |
| **Console tests of business rules** | `SF.Services.Orders.cancel('ORD-1004')` called twice, comparing product stock before and after. The second call returned `ok:false` and stock did not change. |
| | `SF.Services.Orders.updateStatus('<completed id>', 'Pending')` is rejected. |
| | `SF.Services.core.changeStock(product, -9999, …)` throws. |
| **LocalStorage inspection** | After every action I looked at `stockflow_data_v1` in DevTools, and reloaded the page to confirm persistence. |
| **Corruption test** | Stored invalid JSON in the key and reloaded. The app recovered with demo data and showed an error toast. |
| **Malicious input** | Product name `<img src=x onerror=alert(1)>` displays as text and nothing executes. A CSV cell starting with `=` is neutralised on export. |
| **Boundary input** | Empty, whitespace, `0`, negative, decimal and very large numbers in price, stock, threshold and quantity. |
| **Stock-rule edge cases** | Ordering more than available; two lines of the same product whose combined quantity exceeds stock; an order with one valid line and one invalid line (no stock deducted). |
| **Responsive and accessibility** | About 375 px, 768 px and desktop widths; keyboard-only navigation (Tab, Esc); dark mode on every page. |
| **State-handling checks** | Empty arrays in the console to see every empty state; fast navigation clicks to confirm the stale-render guard; a thrown test error to confirm the global error toast. |

---

## 5. Examples of incorrect AI suggestions and how I handled them

### Example : Loading state was effectively missing

- **What the AI claimed:** the app had loading, empty and error/success states.
- **What was actually true:** the loading spinner only appeared for 350 ms on the first page load. Navigating between modules showed no loading state at all, and uncaught exceptions inside event handlers had no visible error message.
- **How I found it:** I reviewed the code against the assessment's UI/UX checklist and could not see the loading state when using the app.
- **How I handled it:**
  1. I asked the AI to audit the UI/UX requirements against the code.
  2. I reviewed its proposed fix, which has three parts: a loader on every route change, a render token so a slow render cannot overwrite a newer page, and global `error` / `unhandledrejection` toasts.
  3. I applied it in `app.js` and re-tested with the state-handling checks in section 4.
- **Lesson:** an AI statement that a requirement is "implemented" is a claim to verify. I now check each requirement against the running app.

