# Local Persistence

Local-first hooks read and write through the owning SQLite repositories. Keep
database work set-based so result size does not multiply the number of queries.

## Query shape

- Prefer Drizzle operators and aggregates for predicates, joins, ordering, and
  aggregate reads. Use `sql` only for SQLite expressions Drizzle does not model,
  such as JSON functions, `excluded` values in UPSERTs, atomic arithmetic, and
  per-row `CASE` assignments in batched updates.
- Do not execute a database query inside a loop that maps or validates a result
  set. Load related rows with one query using joins or `inArray`, then map them
  in memory.
- A `Many` repository method must not call a single-row repository method for
  each input row. Use bulk `insert(...).values(rows)`, set-based updates, and
  deletes for the batch.
- Do not replace sequential N+1 calls with `Promise.all` over one query per row;
  that still performs N database operations and adds concurrent load.
- Keep JavaScript loops that only validate already-loaded data, build result
  values, or preserve input order. Database work inside a loop is acceptable
  only when each step depends on the previous database result and batching
  would change transaction or ordering semantics; keep that dependency clear.
- If a database parameter limit requires chunking, use bounded batches rather
  than one query per row.

## Relations and outbox

- Preload related records for the complete batch, index them by ID, and build
  relation rows in memory. Insert or delete relation rows as a batch.
- Keep local entity changes and their outbox records in the same SQLite
  transaction. Multi-row outbox inserts are preferred when each record can
  retain its own dependency sequence and the returned sequences can be mapped
  back to input records.
- Preserve authorization checks, per-entity dependencies, and input/result
  ordering when batching. A performance change must not weaken those checks or
  drop an outbox operation.
