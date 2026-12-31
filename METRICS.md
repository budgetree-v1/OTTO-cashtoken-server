# Dashboard and Reports metrics

Scan events, scanned QR codes and transactions are different things. Their
counts can all be correct and still differ.

| Metric | Definition | Period |
|---|---|---|
| Payout transaction | One payout attempt (one `transactions` record). A failed payout frees its QR code, so one code can have several transactions. | All time |
| – paid / pending / failed | `SUCCESS` or `PAID` / `PENDING` / `REJECTED` (or `FAILED` on old records) | All time |
| Scan event ("With location") | A payout transaction, whatever its outcome, with a valid location inside India | All time |
| Failure reason | What the payout provider answered, without account numbers or UPI IDs. Stored since December 2026; older failures say "Reason not recorded". | – |
| Resolution of a failed transaction | What the same QR code did since: paid on another attempt, another attempt in progress, or not paid yet | Now |
| Customer ("Customer Count") | One valid Indian mobile number on a payout transaction, whatever its outcome. `+91 98…`, `098…` and `98…` are the same number; the name does not matter. Transactions without a valid mobile are left out. | All time |
| Customer QR scans | Distinct QR codes on the customer's payout transactions. A failed payout that is retried is one scan but several transactions. | All time |
| Customer scanned value | Reward value of those QR codes, each counted once, paid or not | All time |
| Customer amount paid ("Total Amount Disbursed") | Sum of the customer's paid transactions | All time |
| Customer filters | They choose which customers are listed. Each customer's figures stay lifetime figures. City, campaign and dates must match on one and the same transaction; dates are Indian days. | – |
| Scanned QR | A distinct QR code with `isUsed = true` | All time |
| Active / inactive QR | Active: both the code and its campaign are switched on. Inactive: either is off. Scanned codes are included. The same on the Dashboard and in Reports. | Now |
| QR state | Exactly one of: scanned, held (someone is redeeming it now), disabled (the code or its campaign is off), available | Now |
| Scan rate | Scanned QRs / total QRs | Now |
| City | The nearest listed city within 120 km. Different GPS spots in one city count once. | Same as scan events |
| Unknown Location | No valid coordinates, or over 120 km from every listed city. Never counted as a city or in a region: listed apart. The Dashboard's city and region figures only have the second kind, because a scan event has valid coordinates. | Same |
| Region | Metro, Tier 1 or Tier 2/3 as listed per city in `indian-city-boundaries.ts`. This is our own grouping, not a government one. | Same |
| Least scanned city | Every named city that shares the lowest count. Cities without scans are not known, so not listed. | Same |
| Average per city | Scans in named cities / number of named cities, shown as a whole number (7.5 → 7, 7.6 → 8). `avgScansPerCityExact` is not rounded. | Same |
| Scanned / unscanned QR value | Sum of the reward stored on the scanned / unscanned codes: what a scan pays | Now |
| Available / switched-off value | The unscanned value in two parts: on codes that can still be claimed, and on codes that are off or whose campaign is off | Now |
| Paid out | Sum of paid transactions: what customers actually received | All time |

## Checks that must always hold

- total QRs = scanned + held + disabled + available = scanned + unscanned = active + inactive
- total scans = scans in named cities + unknown location = Metro + Tier 1 + Tier 2/3 + unknown location
- unscanned value = available value + switched-off value
- transactions in the period = total scans + transactions without a usable location
- transactions = paid + pending + failed
- all transactions = transactions of all customers + transactions without a valid mobile

`GET /statics/scan-locations` returns `transactionsInPeriod`,
`unlocatedTransactions` and `distinctQRsInPeriod` for this reconciliation.

## Reports page (`/reports/*`)

Figures, drill-down lists and files come from the same tables in
`src/modules/report/report-tables.ts`, so they can't disagree.

| Term | Definition |
|---|---|
| Filters | Campaign, product and cashback type choose campaigns, and with them their QR codes and transactions. Dates (Indian days), place, status and payment mode choose transactions. QR and budget figures are always "now". |
| Transactions by city, state, region | Every transaction counts. Those without a usable location are "Unknown Location"; "With location" on the Dashboard leaves them out. |
| Success rate | Successful / (successful + rejected + failed). Pending is left out. |
| New customer | First transaction ever, over all campaigns, was in that month. |
| Repeat customer | Two or more distinct QR codes within the filters. |
| Retention | Share of the previous month's customers with a transaction this month. |
| Reward budget / used / remaining | Reward value of all / scanned / unscanned codes of the campaign. |
| Total spend | Lifetime payouts and payout charges that were not refunded, plus platform fee and GST. |
| Top / least campaigns | By scan rate, only campaigns that have QR codes. |
| Wallet ledger | Rebuilt from campaigns, payouts, approved fund requests and verified recharges. Changes to the balance without such a record are not listed, so credits − debits need not equal the balance. A refund carries the time the transaction was last updated. |
| QR codes without a campaign | In no figure on this page; their number is shown when there are any. |

Only admins can download (`GET /reports/export`). Files have full mobile
numbers, and never bank, IFSC, UPI or coordinates. On screen, mobiles are
always masked.

Every export an admin asks the server for is saved in the `export_logs`
collection: who, when, which export and which filters.

## QR values after editing a campaign

Editing the amount of a campaign changes the campaign only. Codes that already
exist keep the reward they were made with, and that is what they pay. So the
unscanned value can be far from "campaign amount × unscanned codes". The script
below lists every campaign where they differ.

## Checking against the database (read-only, mongosh)

`mongosh "<MONGO_URI>" scripts/check-metrics.mongosh.js` prints the campaign,
QR code and transaction totals straight from the records, and counts records that
don't fit together. It does not cover cities. By hand:

```js
db.transactions.aggregate([{ $group: { _id: "$payoutStatus", count: { $sum: 1 }, amount: { $sum: "$amount" } } }])
// the code's own switch only, without the campaign's
db.qrs.aggregate([{ $group: { _id: { used: "$isUsed", active: "$isActive" }, count: { $sum: 1 }, amount: { $sum: "$amount" } } }])
```
