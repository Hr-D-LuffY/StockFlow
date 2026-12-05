# StockFlow – Smart Inventory & Order Management

Internal admin tool for a fictional e-commerce business: products, inventory, orders, activity log and live analytics.
Built with **HTML5, CSS3 and vanilla JavaScript (ES6+)**. Data persists in **LocalStorage**. No frameworks, no build step.

- **Live demo:** <your-github-pages-url>
- **Repository:** <your-repo-url>

## Setup

```bash
git clone <your-repo-url>
cd stockflow
# Option A: just open index.html in a browser
# Option B: serve locally
npx serve .      # or: python3 -m http.server 8000
```

First load seeds fictional demo data. Use **Reset demo data** (sidebar) to restore it.

## Features

- **Dashboard** – total products/orders/revenue, low-stock list, recent orders, top sellers (all computed from stored data)
- **Products** – add/edit/delete, validation (unique SKU, positive price, integer stock), search, category filter, price/stock/name sorting
- **Inventory** – increase/decrease stock, per-product thresholds, low/out-of-stock flags, full adjustment history, never negative
- **Orders** – multi-item orders, details, search/filter/sort, status updates, cancellation
- **Activity log** – timestamped product, inventory and order events with search and filter
- **UI/UX** – responsive (desktop/tablet/mobile), loading & empty states, toasts, confirm dialogs
- **Bonus** – smart low-stock alerts, CSV export (products, orders), CSV product import, dark mode

## Business rules and where they live

| Rule                                | Implementation                                                                                |
| ----------------------------------- | --------------------------------------------------------------------------------------------- |
| Order creation reduces stock        | `Orders.create` → `core.changeStock`                                                          |
| Insufficient stock blocks the order | Pre-validation of all lines before any deduction (all-or-nothing); duplicate lines are merged |
| Cancel restores stock               | `Orders.cancel`                                                                               |
| No double restore                   | Guard on `status === 'Cancelled'` **and** `stockRestored` flag                                |
| Completed → Pending blocked         | Explicit check + `TRANSITIONS` map in `Orders.updateStatus`                                   |
| Stock never negative                | Single choke point `core.changeStock` throws if result < 0                                    |

### Design decisions

- **Revenue** = sum of _Completed_ orders. Top sellers count non-cancelled orders.
- **Completed and Cancelled are final** (completed orders cannot be cancelled or reverted).
- Orders store a **snapshot** of product name/SKU/price, so later product edits don't rewrite history.
- A product with Pending/Processing orders **cannot be deleted**.
- Stock is **not editable in the product form**; it only changes via Inventory or Orders so history stays accurate.
- All user content is HTML-escaped to prevent XSS; CSV export neutralises formula injection.

## Project structure

```
index.html
css/style.css
js/utils.js, storage.js, ui.js, app.js
js/services/  core, activity, products, inventory, orders, stats   (business logic, no DOM)
js/views/     dashboard, products, inventory, orders, activity     (rendering + events)
```

## Manual test checklist

1. Create an order for 3 × a product with stock 8 → stock becomes 5 and a stock-history row appears.
2. Try ordering more than available → blocked with an error, stock unchanged.
3. Cancel that order → stock back to 8; the Cancel button disappears. The service also rejects a second cancel.
4. Move an order to Completed → no way back to Pending; status dropdown is gone.
5. Decrease stock by more than available → blocked.
6. Add a product with a duplicate SKU, price 0 or stock -1 → validation errors.
7. Delete a product → confirm dialog; deleting one in an open order is blocked.
8. Reload the page → data persists. Resize to mobile width → layout adapts.

## Screenshots

**Dashboard**
![Dashboard](screenshots/dashboard.png)
**Products**
![Products](screenshots/product.png)
**Inventory**
![Inventory](screenshots/inventory.png)
**Orders**
![Orders](screenshots/order.png)
**Activity Log**
![Activity Log](screenshots/activity_log.png)
**Mobile Version**
![Mobile](screenshots/mobile.png)
