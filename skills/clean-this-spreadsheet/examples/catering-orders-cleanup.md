# catering-orders.csv: cleaned

**Result:** 9 rows in, 7 rows out, 20 changes. Cleaned file: `out/catering-orders-cleaned.csv`. Every change is in `out/catering-orders-changes.csv`.

## What was fixed
| Fix | How many |
| --- | -------- |
| Extra spaces removed (names and a city) | 3 |
| Dates put in one format (2026-03-14) | 6 |
| Amounts turned into numbers (removed $ and thousands commas) | 6 |
| Accounting negative "(120.00)" turned into -120.00 | 1 |
| "portland" changed to "Portland" | 2 |
| Blank row removed (row 5) | 1 |
| Duplicate row removed (row 7, same as row 3) | 1 |

## Please check
- Row 9, Amount: "TBD" is not a number, so it was left as is. Fill it in or leave the cell empty, or totals will skip it.
- Row 8, Email: "LENA.FISCHER@example.com" is in capitals. Emails work either way, but you may want it lower case to match the rest.
- Row 8, Notes: the note has a line break inside it ("Call first / side door"). It is kept, and Excel shows it on two lines.

## Duplicates
- Rows 3 and 7 were identical (order 1002, Marcus Bell). Row 7 was removed.
- Rows 2 and 10 share the email priya.raman@example.com but are different orders (1001 and 1007). Both are kept: this looks like a repeat customer, not a duplicate.

## Next steps
- Turn the cleaned file into a sales total by city with the pivot summary kit.
- Keep your original workbook; the CSV holds values only, not formulas or formatting.
