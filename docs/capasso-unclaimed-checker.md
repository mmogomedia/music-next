# CAPASSO Unclaimed Royalties Checker

`/tools/capasso-unclaimed` lets an artist check whether CAPASSO (the South African mechanical-rights
society) is holding money for their songs. CAPASSO emails members lists of works it collected for but
could not match to a member; unclaimed digital royalties are held for three years (rule 6.9.1), paid at
the original rate if claimed in time, then go to other members.

## Releases

A release is one CAPASSO publication: two spreadsheets, each recognised by its headers.

| List              | Sheets                                        | Columns                                                                                               |
| ----------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| ONI TOP 80K       | one                                           | Ranking, ONI_CODE, Title, Subtitle, Performer, Writers, ISRC, First_Informed_Date (dd/mm/yyyy)        |
| No Info Broadcast | one per channel and quarter (`KYKNET Q22026`) | BROADCAST DATE, TAPE NUMBER, TITLE, ARTIST/COMPOSERS, PUBLISHERS, DURATION, TOTAL DURATION, WORK CODE |

An admin adds one at **Admin → CAPASSO Lists** (`/admin/dashboard/capasso`) with its name, the
distribution it is for and the notification cut-off date. The browser reads the files (the ONI file is
larger than a serverless request may be) and sends only the rows, in chunks, to a DRAFT release;
Publish makes it the release artists search. The newest published release is the live one. The raw
files are never stored or served.

While reading, the parser:

- rebuilds titles Excel turned into dates or times ("2 A.M." stored as 02:00 becomes `2 AM`, "25/8"
  stored as 25 August becomes `25/8`) and flags them;
- puts a broadcast date read month-first back into the sheet's quarter (`11/04/2026` read as 4 November
  on a Q2 sheet becomes 11 April);
- names each broadcast line's channel and quarter from its sheet.

## Matching

Search terms are names (stage, legal, co-writer), song titles or ISRCs. Everything is compared word by
word after normalising case, accents, punctuation and spacing, and performers and writers are compared
one person at a time, so words from two different writers never make one name. Each match says how
strong it is:

| Match                | Example                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------ |
| Same ISRC            | `ZA-C03-25-01902` = `ZAC032501902`                                                         |
| Exact match          | the whole writer or title is the term                                                      |
| Exact words          | the term's words appear together, in order                                                 |
| All words match      | every word, any order                                                                      |
| Similar spelling     | `Keinelwe` for `Keneilwe`, `Ceaser` for `Caeser` (vowels or a swap; consonants must agree) |
| Part of the name     | `Jack Njuzi` for `Keneilwe Jack Njuzi` (most of a 3+ word name)                            |
| Start of a word      | `Njuz` → `Njuzi`                                                                           |
| Inside a longer word | `Yini` in `Nomayini` (shown last, to check)                                                |

The first five are shown as likely matches; the rest are folded under "possible matches". Only rows
that match a term are returned, at most 50 per term.

## Saved names

A signed-in user can save up to 20 names, titles and ISRCs. The page then fills them in, and says when
a release has been published since they last searched them.

## Code

| Piece                        | Where                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------ |
| Parser (pure)                | `src/lib/capasso/parse.ts`, `xlsx.ts`                                                |
| Matcher (pure)               | `src/lib/capasso/match.ts`, `normalize.ts`                                           |
| Search, release, saved names | `src/lib/capasso/service.ts`, `watchlist.ts`                                         |
| Admin upload                 | `src/lib/capasso/admin-service.ts`, `src/app/api/admin/capasso/`                     |
| Public API                   | `src/app/api/capasso/search`, `src/app/api/capasso/watchlist`                        |
| Pages                        | `src/components/tools/capasso-unclaimed/`, `src/components/dashboard/admin/capasso/` |
