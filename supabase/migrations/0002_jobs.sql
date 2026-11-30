-- Scheduled jobs (Supabase: enable the pg_cron extension first).
-- Times are UTC; Sri Lanka is UTC+5:30.

-- 00:05 on the 1st of each month in Colombo = 18:35 UTC on the last day of the
-- previous month; running daily at 18:35 and checking the date keeps it simple.
select cron.schedule('monthly-fees', '35 18 * * *', $$
  select generate_month_fees(to_char((now() at time zone 'Asia/Colombo'), 'YYYY-MM'))
  where extract(day from now() at time zone 'Asia/Colombo') = 1
$$);

-- Fee reminders are queued by the "send-reminders" Edge Function (WhatsApp
-- Cloud API utility template, SMS fallback), triggered daily at 09:00 Colombo.
-- select cron.schedule('fee-reminders', '30 3 * * *', $$ select net.http_post(...) $$);
