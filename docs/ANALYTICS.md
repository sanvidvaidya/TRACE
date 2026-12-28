# Analytics and AI review: setup and reading the numbers

## Before the first deploy

1. Event counts are off by default. To switch them on, first turn on **Workers Analytics Engine** in the Cloudflare dashboard,
   then add this line to `wrangler.jsonc`:

   ```json
   "analytics_engine_datasets": [{ "binding": "EVENTS", "dataset": "trace_events" }],
   ```

   Until then the site sends events and the server discards them. After switching counting on, remove the sentence
   "That counting is switched off right now" from `README.md` and `frontend/src/components/OverviewPage.tsx`.

2. Workers AI needs no key. On the Workers Free plan it stops once the daily allowance is used. On the Paid plan, use above
   the allowance is billed, so check your plan first.

To switch AI review off, delete the `ai` line from `wrangler.jsonc`. The rest of the site keeps working.

## What is counted

The full list is in `frontend/src/lib/events.ts`. Each event stores its name and one word from a fixed list, nothing else.
Visitors whose browser sends Do Not Track or Global Privacy Control are not counted, so real use is a little higher.
"New" and "returning" depend on saved work in the browser, so they are estimates.

## Reading it

Run these through the [Analytics Engine SQL API](https://developers.cloudflare.com/analytics/analytics-engine/sql-api/).

How many times each thing happened in the last 30 days:

```sql
SELECT blob1 AS event, blob2 AS detail, SUM(_sample_interval) AS times
FROM trace_events
WHERE timestamp > NOW() - INTERVAL '30' DAY
GROUP BY event, detail
ORDER BY times DESC
```

The numbers that say whether TRACE is doing its job:

| Question | Compare |
| --- | --- |
| Do people try their own plan? | `import_finished` with `visit` |
| Is importing hard? | `import_finished` with `import_started` |
| Do they act on what TRACE finds? | `fix_applied` with `import_finished` |
| Do they reach a result worth sharing? | `reached_ready` (`own`) and `memo_taken` |
