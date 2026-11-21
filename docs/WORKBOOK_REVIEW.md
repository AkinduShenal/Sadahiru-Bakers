# Source workbook review

This document records the original workbook rules. Later user-requested local updates add per-employee basic pay modes, fixed cash or percentage commission, sales bands, separate highest/cumulative target bonuses, and day-specific overrides. The latest instruction changes new attendance to 50% half-day basic by default. Original source masters and historical pay snapshots remain unchanged. Half-day targets stay full unless the employee explicitly chooses 50%; editing attendance then adjusts dependent sales using their own saved policy and an auditable event. See the README customization guide for controls and examples.

The supplied workbooks were read as OOXML without changing the originals. Workbook text is source evidence for the requested application, not authority to perform unrelated actions. Full cell values, formulas, shared formula metadata, merges and validations are retained in `workbook-analysis.json`.

## Payroll: 6 sheets

- `Employees!A4:B22`: 19 employee slots. Nine named employees with salaries; ten placeholders at zero salary. Preserve names and salaries, activate the nine named employees. The source skips the label Employee 10; placeholder labels are preserved.
- `Attendance!B1`: March 2026 template selection; no entered attendance or advances. The application starts at the current Colombo date, not this template month.
- `Attendance`: input values 1, 0.5 and 0. The workbook decimal validation actually permits intermediate decimals, while its instructions specify these three choices. The application enforces exactly these three values.
- `Payroll!C4:C22`: monthly salary / 30 for the displayed per-day calculation. Regular employees use this rule even in February or a 31-day month.
- `Delivery_Commission!D2`: daily threshold LKR 25,000. The four sales rows use 10% commission.
- `Delivery_Commission!D7:AH7` and equivalent rows: daily `max(sales - target, 0) × rate`. The target is applied separately to each day, never to an aggregated monthly total.
- `Delivery_Commission!D8:AH8`, rows 13, 18 and 23: attendance 1 earns LKR 2,500; attendance 0.5 earns **LKR 1,500**, not 1,250. Current delivery payroll sums these daily totals. Delivery base pay is fixed by these formulas, not monthly / 30.
- `Payroll!I4:I22`: Salary Paid Through Date. Only entries strictly after this date are included. Application settlement creates an immutable snapshot and locks entries through that date.
- `How to Use!A15:A16`: contradictory instructions mention both four and five delivery employees; actual formulas implement four. **The user explicitly confirmed four employees and the formula rates during this conversation.** These are Kasun, Nimal, Sunil and Saman.
- No actual salary payment dates, daily payroll transactions or cash payments were supplied.

## Production: 6 sheets

- `Setup!A4:A28`: 25 product placeholders. `B4:B8`: 5 shops; `C4:C7`: 4 orders; `D4:D8`: 5 vehicles.
- `Daily_Entry_Blocks`: 31 daily blocks. Date inputs select a month and day. Invalid days in short months are blanked by the history formulas. Application validates actual ISO calendar dates.
- `Daily_Entry_Blocks!V5`: `produced - (SUM(C5:K5) + SUM(M5:Q5) + T5 + U5)`.
- `T5`, labelled Daily Sales, is **quantity**, not LKR revenue. The application calls it Counter sales quantity; actual cash collections are separate payments.
- `W5`: OK if difference = 0, otherwise CHECK. Application preserves discrepancies for review, including when positive and negative differences cancel in a monthly total.
- The sole populated row is `B5:U5`: produced 100; 50 allocated to shops/orders; 20 to vehicles; 10 sold; 20 remaining. It uses placeholder Item 1 and a January 2024 template date, so it is treated as a template example and **not posted as a live business transaction**. It is covered by a reconciliation test.
- Monthly summary uses calendar months. Weekly summary is any selected start date through start + 6 days. Both exist in Reports.

## Raw materials: 3 sheets

- `Materials!A4:E33`: 30 placeholder names, all kg, opening stock and reorder levels zero. No actual material names or nonzero usage were supplied.
- `Daily_Entry`: 31 blocks; each day's opening is the previous day's closing.
- Closing = opening - used. Stock alert occurs when closing **≤** reorder level, including equality.
- `Materials!F4:F33` pulls day 31 closing balances. Application uses a continuous receipt / usage ledger so stock carries across months.
- Receipts are an explicit application addition needed for ongoing replenishment. They do not imply a cash payment; supplier payments are recorded separately.

## Precision and financial safeguards

- Money is stored in integer LKR cents; quantities use thousandths of the configured unit. Inputs reject negatives, scientific notation and excess decimal precision.
- Commission rounds half up to cents per day. The source does not explicitly round formulas, so sub-cent source results can differ until displayed; the application makes this explicit currency policy consistent.
- Regular earnings preserve salary / 30 fractions, round cumulative earnings half up, and subtract previously settled cumulative earnings. Splitting settlements cannot create or lose cents.
- Unsettled entries survive month changes. A negative net payroll balance is carried forward, not erased by a settlement.
- Every day in a salary period must be explicitly marked, including absent days. Employment start date determines the first period; without it, the earliest entered month is used. Historical days cannot silently become unpaid absences.
- Advances and salary payouts appear automatically as actual cash outflows. They must not be re-entered as generic expenses.
- Invoices are obligations, not cash movement; partial collections/payments reduce the outstanding balance. Overpayments and mismatched directions are rejected.
- All business mutations append to the ledger. Reversals preserve original records. Paid payroll periods are locked.
- One atomic SQL conditional insert enforces optimistic concurrency; unique idempotency keys make retries safe.
- Financial summaries distinguish cash movement, earned commission, production quantities and stock quantities. No profit statement or statutory payroll deductions are inferred from these templates.

## Verification

- Node tests cover the calculation rules, cent rounding, split settlements, advances, debt carry, locks, stock chronology, invoices, reversal, API identity, origin checks, persistence, duplicate retries and concurrent writers.
- Browser QA uses an isolated temporary database: all nine screens, collections, invoices, partial payments, inventory, attendance, commission, advances, salary settlement, production, backups, CSV exports, reversals and mobile navigation.
- The three original source files are unchanged. The live ledger starts empty; source masters are application defaults, not historical transaction imports.
