---
name: clean-this-spreadsheet
description: "Clean up a messy spreadsheet saved as CSV: trim stray spaces, put every date in one format, turn \"$1,240.00\" text into real numbers, unify capitalization, remove blank rows, find duplicates, and split or merge columns, with a change log of every edit. Use when someone says \"clean up this spreadsheet\", \"fix the dates in my sheet\", \"my numbers are stored as text\", \"find the duplicates\", \"remove blank rows\", \"split full name into first and last\", \"tidy this export\", or shares a messy CSV, Excel, or Google Sheets export."
license: MIT
---

> From [SlashClone](https://slashclone.dev/@clone-data/clean-this-spreadsheet): install it in one step, see what it can touch, and clone your own version there.

# Clean this spreadsheet

Exports and copy-pasted lists come with extra spaces, three date formats, numbers stored as text, the same city spelled two ways, blank rows, and repeated rows. Sorting, filtering, and formulas all break on that. This kit cleans the file in one pass, writes a new cleaned copy, and keeps a change log of every edit so nothing changes silently.

## Inputs

1. **The spreadsheet as a CSV file.** In Excel: File, Save As, "CSV UTF-8". In Google Sheets: File, Download, "Comma separated values". Only the current tab is saved, so export each tab you need. Save it to `data/<name>.csv`. If the person pastes a table, save it as CSV there.
2. **The date format they want**: `2026-03-14` (default, sorts correctly everywhere), `03/14/2026` (US), or `14/03/2026` (most other countries).
3. **What counts as a duplicate**, if they know: a whole repeated row, or the same email, ID, or name. Ask only if duplicates matter to them.
4. **Any split or merge** they want, for example "Full name" into "First name" and "Last name", or "City" plus "State" into "Location".

## Steps

1. **Run the cleaner.** Start with the defaults plus any choices from the inputs:

   ```bash
   node scripts/clean-csv.mjs data/<name>.csv out --key "Email"
   ```

   Options: `--dates iso|us|eu`, `--day-first` (when every date could be read either way, like 03/05/2026, and they are day first), `--drop-duplicates` (remove exact repeated rows, keeping the first), `--key "Col"` (list rows that share a value, never removed), `--split "Full name" --into "First name,Last name"` (optional `--on ","`), `--merge "City,State" --as "Location" --with ", "`, `--keep-case`, `--keep-blank-rows`, `--decimal-comma`.

   It writes three files to `out/`: `<name>-cleaned.csv` (open this in Excel or Sheets), `<name>-changes.csv` (one line per edit: row, column, before, after, what), and `<name>-report.json` (column types, values it could not read, duplicates, notes).
2. **Read the report before you write anything.** Check:
   - `assumptions`: every note there must reach the person, especially about dates read month first or day first.
   - `odd_values`: values in a date or number column the script could not read (like "TBD"). It left them as they were. List each with its row.
   - `exact_duplicates` and `key_duplicates`: list the row numbers. Rows that share an email but differ elsewhere need a person to decide; never merge them yourself.
   - `similar_values`: values that differ only by punctuation, like "N.Y." and "NY". The script does not change these. Suggest which to keep.
3. **Rerun if a choice was wrong** (for example `--day-first`, or `--drop-duplicates` once they confirm). The input file is never changed, so reruns are safe.
4. **Write the summary** in the format below. Row numbers are spreadsheet row numbers (the header is row 1).

## Output format

```markdown
# <file name>: cleaned

**Result:** <rows in> rows in, <rows out> rows out, <N> changes. Cleaned file: `out/<name>-cleaned.csv`. Every change is in `out/<name>-changes.csv`.

## What was fixed
| Fix | How many |
| --- | -------- |
| Extra spaces removed | 3 |

## Please check
- Row 9, Amount: "TBD" is not a number, left as is.
- Dates: <how ambiguous dates were read, if any>

## Duplicates
- Rows 3 and 7 are identical (<removed / kept>).
- Rows 2 and 10 share the email priya.raman@example.com but differ elsewhere. Decide which to keep.

## Next steps
- <one or two useful follow-ups, like making a pivot summary or chart>
```

## Guardrails

- Never edit the original file. Write only to `out/`.
- Never delete rows that merely share a key value; only list them. Remove exact duplicates only with `--drop-duplicates` and say so.
- Never guess a value for a blank or unreadable cell.
- Keep the data local. Do not paste customer data into web searches or other tools, and do not repeat personal details beyond what the summary needs.
- The script cannot read Excel formulas or formatting; a CSV holds values only. Tell the person to keep their original workbook.
