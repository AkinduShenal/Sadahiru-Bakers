# Sadahiru Bakers admin

A private bakery dashboard built from all 15 sheets in the three supplied Excel workbooks. Includes payments, receivables/payables, attendance, delivery commission, advances, payroll settlements, production reconciliation, raw material stock, reports, CSV downloads and a complete JSON backup.

## භාවිතය ආරම්භ කරන්න

1. **Settings** තුළ employee නම් සහ salaries පරීක්ෂා කරන්න. Source එකේ delivery full day රු.2,500 / half day රු.1,500 තිබුණත්, ඔබේ අලුත් උපදෙස් අනුව අලුතින් save කරන attendance සඳහා default half-day basic එක full-day basic එකේ 50% වේ. කලින් save කළ amounts වෙනස් නොවේ.
2. Payroll පටන් ගන්න දිනය **Employment / payroll start** ලෙස සකසන්න. එදින සිට දිනපතා Attendance mark කරන්න; නිවාඩු දින සඳහා Absent තෝරන්න.
3. Product, shop, order සහ vehicle placeholder නම් ඔබේ නම්වලට වෙනස් කරන්න.
4. **Raw materials** තුළ material නම්, unit සහ reorder level සකසා, opening stock එක Received / opening stock ලෙස ඇතුළත් කරන්න.
5. **Payments** තුළ ලැබුණු සහ ගෙවූ මුදල් සටහන් කරන්න. Salary advance සඳහා **Record advance** භාවිත කරන්න; එම මුදල Payments යටතේ නැවත ඇතුළත් නොකරන්න.
6. **Payroll → Review & settle** තුළ amount එක පරීක්ෂා කර, ඇත්තටම ගෙවූ පසු payment date/reference සමඟ සටහන් කරන්න. Paid-through දක්වා attendance, advances සහ delivery sales lock වේ.
7. **Reports → Download full backup** මගින් JSON backup එකක් නිතර ලබාගන්න. CSV reports Excel මගින් විවෘත කළ හැකිය.

## Basic salary සහ commission customize කරන්න

**Settings → Employees & pay rules → Edit** තුළ එක් එක් සේවකයාට වෙනම rules සකසන්න:

- **Basic pay calculation:** monthly basic salary ÷ 30, daily basic, හෝ basic salary නොමැති commission-only ක්‍රමය. Sales target එකට නොගියත් attendance අනුව basic salary ලැබේ. Half-day default එක 50% වේ; වෙනම ගිවිසුමක් තිබේ නම් Custom half-day amount තෝරා වෙනත් මුදලක් දිය හැකිය.
- **Commission calculation:** commission නැති ක්‍රමය, fixed percentage එකක්, sales bands අනුව වෙනස් percentages, හෝ **Fixed cash by sales target** ලෙස රු.100 / රු.200 වැනි fixed amounts.
- **Commission applies to:** target ඉක්මවන කොටසට / එක් එක් band එකේ කොටසට පමණක් rate එක යෙදීම, හෝ target / band එකට ළඟා වූ විට මුළු දවසේ sales amount එකට එම rate එක යෙදීම. මේ ක්‍රම දෙකෙන් ලැබෙන අගයන් වෙනස් නිසා preview එක බලන්න.
- **Sales bands:** අවම sales amount එක සහ percentage එක ඇතුළත් කර **Add sales band** මගින් තවත් ranges එකතු කරන්න. Thresholds කුඩා අගයේ සිට විශාල අගයට තිබිය යුතුය. උපරිම bands 20කි. මුල් threshold එකට අඩු sales සඳහා commission 0 වේ.
- **Try the calculation:** sample sales amount සහ Present / Half day / Absent තෝරා basic, commission, target bonus සහ එකතුව save කිරීමට පෙර බලන්න. මෙය preview එකක් පමණි; ගනුදෙනුවක් සටහන් නොවේ.

### ඔබ ඉල්ලූ salary categories

| අවශ්‍යතාව | Settings වල තේරීම | උදාහරණය |
| --- | --- | --- |
| Basic + sales මට්ටමට fixed මුදලක් | Daily basic + Fixed cash by sales target | Basic 2,000; 10,000ට 100 / 20,000ට 200 නම්, sales 20,000ට එකතුව 2,200. Highest reached cash reward එක පමණක් ලැබේ. |
| Basic + target ඉක්මවන කොටසට percentage | Daily basic + One percentage rate + Excess / band portions | Basic 2,000; target 10,000; 10% නම් sales 5,000ට 2,000, sales 10,000ට 2,000, sales 15,000ට 2,500. |
| මුළු sales එකෙන් percentage එකක් පමණක් | Commission only + One percentage rate + Whole daily sales + Target 0 | Sales 20,000ට 10% නම් ලැබෙන්නේ 2,000. |

**Optional target bonus** මගින් basic / percentage commission එකට තවත් target reward එකක් එකතු කළ හැකිය. උදාහරණයක් ලෙස 10,000ට රු.100 සහ 20,000ට රු.200 දී:

- **Highest reached bonus only**: sales 20,000ට රු.200 පමණි (සාමාන්‍ය තේරීම).
- **Add all reached bonuses**: sales 20,000ට රු.100 + රු.200 = රු.300. මෙය අවශ්‍ය විට පමණක් තෝරන්න.
- Target එකට සමාන sales amount එකක් තිබුණත් cash reward / bonus එක ලැබේ. Excess percentage එක නම් target එක ඉක්මවන කොටසට පමණි.
- Fixed cash commission ක්‍රමයට එකම milestone එක දෙවරක් ගෙවීම වැළැක්වීමට වෙනම target bonus එක disable වේ.
- Bonuses sales record එක සමඟ එකවරක් සටහන් වී Payroll, settlement, payslip සහ CSV තුළ වෙනම පෙන්වයි. Bonus එක වෙනම payment එකක් ලෙස නැවත ඇතුළත් නොකරන්න.

**Half-day sales targets** default එක full targets තබාගනී. අවශ්‍ය නම් **Use 50% of daily targets** තෝරන්න. එවිට percentage target, cash milestones සහ bonus thresholds half-day දවසේ 50% වේ; reward amounts / commission rates නැවත half නොවේ. Sales save කිරීමට පෙර attendance mark කළ යුතුයි. පසුව එදින attendance වෙනස් කළහොත් commission / bonus එම sales record එකේ saved policy අනුව නැවත ගණනය වී audit trail එකේ සටහන් වේ. Settled dates වෙනස් කළ නොහැකිය. Daily override එකකින් අතින් ඇතුළත් කළ target එක එදිනට අදාළ target එක ලෙස ගන්නා නිසා නැවත half කරන්නේ නැහැ.

උදාහරණයක් ලෙස 25,000 සිට 5% සහ 50,000 සිට 10% යන bands දෙක දී sales 60,000ක් ඇතුළත් කළහොත්:

- **Progressive portions:** 25,000 × 5% + 10,000 × 10% = **LKR 2,250** commission.
- **Whole sales at matching rate:** 60,000 × 10% = **LKR 6,000** commission.

මේවා පැහැදිලි කිරීමේ උදාහරණ පමණි. ඔබේ සැබෑ salary amounts, targets, rates සහ rewards ඔබටම සකස් කළ හැකිය. Half-day 50% default එක අලුත් attendance entries සඳහා පමණි; source master සහ historical snapshots නොවෙනස්ව පවතී.

එක දවසකට පමණක් වෙනස් rate එකක් දාන්න **Delivery commission → Record delivery sales → Use a custom commission rate for this day** තෝරන්න. Percentage, target, calculation basis සහ reason ඇතුළත් කරන්න. එය employee default rules වෙනස් නොකරයි. Rate එක 0% ලෙස ද සැකසිය හැකිය. Unsettled record එකේ custom rate එක ඉවත් කිරීමට **Edit** මගින් checkbox එක ඉවත් කර save කරන්න; එවිට employee ගේ දැනට ඇති policy යොදා ගනී.

Saved commission / bonus ගණනය වූ ආකාරය **Details** මගින් බලන්න. **Export commission** CSV එකේ saved rule, percentage / cash bands, bonus method, daily override reason සහ commission / bonus amounts ඇතුළත් වේ.

Employee rules වෙනස් කළත් කලින් save කළ attendance / commission සහ finalized salary payments වෙනස් නොවේ. Unsettled date එකක් නැවත save කළොත් පමණක් අලුත් rates යෙදේ. Settled periods lock වී පවතී.

මෙම වෙනස්කම් local version එකට පමණි. පැරණි online version එකට මෙම update එක publish කර නැත.

Templates වල actual payments, attendance හෝ material usage නොතිබූ නිසා live ledger එක හිස්ව ආරම්භ වේ. Sample production row එක transaction එකක් ලෙස import කර නැත. Historical migration අවශ්‍ය නම් ඔබේ සැබෑ records සපයා reconciliation කළ යුතුය.

## Run locally

Node.js 24 or newer is required. The application itself has no third-party runtime dependencies.

To get the project from GitHub on another computer:

```sh
git clone git@github.com:AkinduShenal/Sadahiru-Bakers.git
cd Sadahiru-Bakers
npm start
```

The repository contains application code and templates. Your local database, downloaded backups, environment secrets and dependencies are excluded. A fresh clone starts with an empty local transaction ledger; GitHub does not synchronize your bakery's saved transactions.

For the existing copy on this Mac:

```sh
cd /Users/akindushenal/Desktop/Sadahiru_Bakers/sadahiru-admin
npm start
```

Open `http://127.0.0.1:4173`. Local records persist in `.data/bakery.sqlite`. Local preview is intentionally restricted to loopback and treats its user as the owner. Do not expose the local development server to a network. Private Sites hosting uses its sign-in boundary; direct Cloudflare hosting uses the owner login described below. Both require authenticated access to business records.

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

## Direct Cloudflare deployment and owner login

The repository root is `sadahiru-admin` on this computer; that directory itself
is the root of the GitHub repository. For Workers Builds, leave the root directory
at the repository root, use `npm run build` as the build command and
`npx wrangler deploy` as the deploy command. Use Node.js 24 or newer for builds.

`wrangler.jsonc` points to `src/cloudflare-entry.mjs`, which protects the generated
`dist/server/index.js` Worker, and binds
`DB` to the separately created `sadahiru-bakers-db` D1 database. Its empty `events`
table was created in the Cloudflare console with both ledger migrations combined;
do not re-run the initial CREATE TABLE or ADD COLUMN against that table.

The `workers.dev` URL is enabled and preview URLs remain disabled. Every page,
asset and API request requires HTTPS and the browser's built-in owner login.
Cloudflare Zero Trust and a payment card are not required for this login.

Before signing in:

1. Generate a random owner password on your own computer with
   `openssl rand -base64 32` and save it in your password manager. Do not paste it
   into chat or commit it. The app accepts 32–128 characters from the base64 or
   base64url alphabet; use the generated random value, not a human-chosen phrase.
2. In the Cloudflare Worker, open **Settings → Variables and Secrets → Add**.
   Select **Secret**, name it `BAKERY_OWNER_PASSWORD`, and paste the generated
   password as the value. Save/deploy the change. This must be a runtime secret,
   not a build variable. Alternatively run `npx wrangler secret put BAKERY_OWNER_PASSWORD`.
3. After the updated code is deployed, open the HTTPS `workers.dev` address
   shown under **Domains** (or **Settings → Domains & Routes**). Sign in using
   username `owner` and the generated password. Until the secret is configured,
   all requests return HTTP 503 and no bakery data is served.

The entry point verifies credentials on every request, replaces any supplied
Sites identity headers with the verified owner, and never enables the local
development bypass. Authenticated responses are marked private and no-store.
Changing the secret rejects the old password immediately. This is one shared
owner account using HTTP Basic authentication, without MFA, account management,
or an application logout button. For a shared computer, use a private browsing
window and close all its windows when finished so credentials are not retained
in a normal browser session.

The existing local ledger has not been migrated to this D1 database. Back it up
and perform a separately verified migration before using the cloud dashboard for
business records.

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
