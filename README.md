# Sadahiru Bakers admin

A private bakery dashboard built from all 15 sheets in the three supplied Excel workbooks. Includes payments, receivables/payables, attendance, delivery commission, advances, payroll settlements, production reconciliation, raw material stock, reports, CSV downloads and a complete JSON backup.

## භාවිතය ආරම්භ කරන්න

1. **Settings** තුළ employee නම් සහ salaries පරීක්ෂා කරන්න. Delivery සේවකයන් Kasun, Nimal, Sunil සහ Saman සඳහා ඔබ තහවුරු කළ full day රු.2,500 / half day රු.1,500 සහ රු.25,000 ඉක්මවන දෛනික sales කොටසට 10% commission යොදා ඇත.
2. Payroll පටන් ගන්න දිනය **Employment / payroll start** ලෙස සකසන්න. එදින සිට දිනපතා Attendance mark කරන්න; නිවාඩු දින සඳහා Absent තෝරන්න.
3. Product, shop, order සහ vehicle placeholder නම් ඔබේ නම්වලට වෙනස් කරන්න.
4. **Raw materials** තුළ material නම්, unit සහ reorder level සකසා, opening stock එක Received / opening stock ලෙස ඇතුළත් කරන්න.
5. **Payments** තුළ ලැබුණු සහ ගෙවූ මුදල් සටහන් කරන්න. Salary advance සඳහා **Record advance** භාවිත කරන්න; එම මුදල Payments යටතේ නැවත ඇතුළත් නොකරන්න.
6. **Payroll → Review & settle** තුළ amount එක පරීක්ෂා කර, ඇත්තටම ගෙවූ පසු payment date/reference සමඟ සටහන් කරන්න. Paid-through දක්වා attendance, advances සහ delivery sales lock වේ.
7. **Reports → Download full backup** මගින් JSON backup එකක් නිතර ලබාගන්න. CSV reports Excel මගින් විවෘත කළ හැකිය.

Templates වල actual payments, attendance හෝ material usage නොතිබූ නිසා live ledger එක හිස්ව ආරම්භ වේ. Sample production row එක transaction එකක් ලෙස import කර නැත. Historical migration අවශ්‍ය නම් ඔබේ සැබෑ records සපයා reconciliation කළ යුතුය.

## Run locally

Node.js 24 or newer is required. The application itself has no third-party runtime dependencies.

```sh
cd /Users/akindushenal/Desktop/Sadahiru_Bakers/sadahiru-admin
npm start
```

Open `http://127.0.0.1:4173`. Local records persist in `.data/bakery.sqlite`. Local preview is intentionally restricted to loopback and treats its user as the owner. Do not expose the local development server to a network. Hosted access uses the private Sites sign-in boundary and requires authenticated identity on each API route.

Optional environment variables: `PORT` and `BAKERY_DATA_DIR`. Local and hosted databases are separate; no test or preview transactions are copied into production.

## Verify and build

```sh
npm test
npm run build
```

Browser QA requires dev dependencies (`npm ci`) and installed Chrome:

```sh
node scripts/browser-qa.mjs
```

This starts a separate server with a temporary SQLite database and does not modify your local or hosted business records.

`scripts/build.mjs` produces a self-contained Cloudflare Worker. `.openai/hosting.json` retains the private Site ID and declares the D1 `DB` binding. The bounded migration under `drizzle/` creates the durable ledger. The Sites workflow packages this migration and applies it before deployment.

## Calculation rules and limits

Read [the workbook review](docs/WORKBOOK_REVIEW.md) for source cell references, discrepancies, assumptions and calculation policies.

- LKR cents and unit thousandths are stored as integers; salary fractions are retained until cumulative settlement rounding.
- Salary records use rate snapshots; changing an employee rate does not silently rewrite previous pay.
- Salary advances are deducted once. Negative balances carry across periods. All days must be marked before settlement.
- Salary payments settle the full calculated period. Use advances for partial payments. Finalized salary settlements are immutable; a correction to a finalized period needs a documented adjustment workflow, which is not implemented in this version.
- Raw material usage cannot create negative stock, including with backdated entries. Unit changes are blocked after movements exist.
- Cash flow is actual money received minus money paid, not profit. Invoices and delivery sales do not automatically represent collected cash.
- EPF, ETF, taxes, overtime, leave entitlements and other statutory calculations were absent from the source workbooks and are not implemented.
- Source masters are built-in defaults; backups contain the entire event history needed to reconstruct changes from these defaults. Keep `src/seed.mjs` consistent when restoring old backups.
- The current read model loads the complete ledger for the owner. This is suitable for a small initial installation; very large histories will need paginated read models and archival. No automatic scheduled offsite backup is configured.

All mutations are atomic append-only events with idempotency and revision checks. No hard-delete endpoint exists. To correct an eligible payment, advance, invoice or stock entry, use **Reverse** and enter the corrected record; both remain in the audit trail.
