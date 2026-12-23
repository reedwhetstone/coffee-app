-- PostHog SQL editor only. Publish as purveyors_cost_v1, without materialization.
-- Include the current partial day and buffer days. Admin selects seven closed UTC start dates.
-- PostHog types cohort as a timestamp once it sees dates, so return its first ten characters.
SELECT substring(toString(properties.cohort), 1, 10) AS cohort,
       properties.source AS channel, event AS step,
       uniqExact(distinct_id) AS visits
FROM events
WHERE timestamp >= now() - INTERVAL 10 DAY
  AND event IN ('roast_cost_landing', 'roast_cost_edit', 'roast_cost_result',
                'roast_cost_catalog', 'roast_cost_offer', 'roast_cost_example_catalog',
                'roast_cost_example_offer', 'roast_cost_any_offer')
  AND properties.source IN ('direct', 'search', 'referral', 'internal', 'unknown')
GROUP BY substring(toString(properties.cohort), 1, 10), properties.source, event
ORDER BY cohort DESC, channel, step
LIMIT 500
