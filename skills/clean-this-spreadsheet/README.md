# Clean up a messy spreadsheet

Export a messy sheet as CSV and get back a cleaned copy: stray spaces trimmed, every date in one format, "$1,240.00" and "(120.00)" turned into real numbers, "portland" and "Portland" made the same, blank rows removed, and duplicates found. Every edit goes into a change log with its row, column, before, and after, so you can check anything, and your original file is never touched. It can also split a column ("Full name" into first and last) or merge two.

## Who it is for

Office workers, small business owners, and anyone handed an export from a CRM, a form, or a colleague that will not sort or add up. No formulas or technical skills needed. Export from Excel (File, Save As, "CSV UTF-8") or Google Sheets (File, Download, "Comma separated values").

## Example

Input: `examples/catering-orders.csv`, an invented catering order list with mixed dates, dollar signs, a blank row, a repeated order, and "portland" in lower case.

```
$ node scripts/clean-csv.mjs examples/catering-orders.csv out --key Email --drop-duplicates
clean-csv: 9 rows in, 7 rows out, 20 changes.
  removed extra spaces 3, removed blank row 1, date format 6, removed currency sign 5, accounting negative (45) turned into -45 1, number format 1, same value, different capitals 2, removed duplicate 1
  blank rows 1, exact duplicate groups 1, rows sharing Email 1 groups, values left for you to check 1
  wrote out/catering-orders-cleaned.csv, out/catering-orders-changes.csv, out/catering-orders-report.json
```

Claude then writes a short summary like `examples/catering-orders-cleanup.md`: what was fixed, the one amount it could not read ("TBD"), and the two orders that share an email but are really a repeat customer, not a duplicate.

## What it can access

- Reads your CSV from `data/` (and the sample in `examples/`).
- Writes the cleaned file, change log, and report to `out/`.
- Runs one script, `scripts/clean-csv.mjs`, which uses only Node built-ins.
- No network and no API keys. Your data never leaves your computer through this kit.
