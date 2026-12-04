# Gotchas for the user's AI

[AGENTS.md](../../AGENTS.md) documents the API. This page lists only what the API can't tell you.

## Data

- **Market codes.** A holding prices only when its `market` is Yahoo's exact code, taken from `/prices/search`: `NASDAQ` or `NYSE`, not `US`; `ASX`; `CCC` for crypto; `JPX`; `HKG`. Everyday names save fine but never price.
- **Costs are in the holding's currency.** A cost copied from an Australian statement for an overseas share may be in AUD. Check before you save it.
- **One holding per place.** The same ticker held at two places is two holdings, each with its own `heldAt`.
- **Duplicates.** A duplicate is the same ticker at the same place, one synced and one entered by hand; both count. Ask before removing the hand-entered one: its trades are its only cost history, and must be deleted first. The same ticker at two places is two real positions.

## Money

- **Cash** is the balance of `transaction` accounts only. An overdraft limit isn't cash. A credit card in credit isn't cash.
- **Debts.** A `loan` account's balance is negative. A negative `credit-card` balance is owed. A debt recorded by hand is positive with `kind` `debt`. The same loan can appear both ways, so count it once.
- **Super is locked.** `superannuation` holdings aren't available to spend.
- **Values set by hand** in `/assets-and-debts` aren't cash. Say how old each `valuedOn` is when you use it.
- **Spending** is `real-out`, from the user's own category and tag. A transaction with neither is untagged; its `redbarkCategory` only names what it was.
- **Redbark's categories aren't the user's.** A `redbarkCategory` is Redbark's label, with no impact tag. The user's own categories and rules decide what is spending.
- **Transfers.** Redbark's `Transfer In` and `Transfer Out` can't tell a move between the user's own accounts from a payment to someone else. Ask the user before you tag them.
- **Neutral should net to about zero.** Money tagged `neutral` that doesn't net out came from, or went to, someone else.
