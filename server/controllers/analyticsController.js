const pool = require("../config/db");
const { cached } = require("../services/cacheService");

/**
 * Demand insight + a transparent, deterministic forecast baseline
 * (moving averages / trend). The reserved `ml_ready` flag marks where a
 * trained model would plug in without changing the API shape.
 */

const forecast = async (req, res, next) => {
  try {
    const { city } = req.query;
    const data = await cached(`forecast:${city || "*"}`, 60000, async () => {
      const demand = await pool.query(
        `SELECT blood_group,
                to_char(date_trunc('week', created_at), 'IYYY-WW') AS week,
                COUNT(*) AS requests
         FROM blood_requests
         WHERE ($1::varchar IS NULL OR city = $1) AND created_at > NOW() - interval '12 weeks'
         GROUP BY 1, 2 ORDER BY 1, 2`,
        [city || null],
      );

      // per-group moving average over available weekly buckets
      const byGroup = {};
      for (const row of demand.rows) {
        (byGroup[row.blood_group] ||= []).push(Number(row.requests));
      }
      const forecastRows = Object.entries(byGroup).map(([group, series]) => {
        const recent = series.slice(-4);
        const avg = recent.reduce((a, b) => a + b, 0) / Math.max(recent.length, 1);
        const prev = series.slice(0, -1).slice(-4);
        const prevAvg = prev.reduce((a, b) => a + b, 0) / Math.max(prev.length, 1);
        const trend = prevAvg === 0 ? 0 : Math.round(((avg - prevAvg) / prevAvg) * 100);
        return {
          blood_group: group,
          weekly_average: Math.round(avg * 10) / 10,
          forecast_next_week: Math.max(0, Math.round(avg)),
          trend_percent: trend,
        };
      });

      const criticalOpen = await pool.query(
        `SELECT blood_group, COUNT(*) AS open_critical
         FROM blood_requests
         WHERE status='OPEN' AND urgency='CRITICAL' AND ($1::varchar IS NULL OR city=$1)
         GROUP BY 1`,
        [city || null],
      );

      return {
        window_weeks: 12,
        model: "moving-average baseline",
        ml_ready: true,
        forecast: forecastRows,
        open_critical_now: criticalOpen.rows.map((r) => ({ ...r, open_critical: Number(r.open_critical) })),
      };
    });

    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
};

const overview = async (req, res, next) => {
  try {
    const data = await cached("insights:overview", 15000, async () => {
      const totals = await pool.query(
        `SELECT (SELECT COUNT(*) FROM users) AS users,
                (SELECT COUNT(*) FROM donors) AS donors,
                (SELECT COUNT(*) FROM hospitals) AS hospitals,
                (SELECT COUNT(*) FROM blood_banks) AS banks,
                (SELECT COUNT(*) FROM camps) AS camps,
                (SELECT COUNT(*) FROM blood_requests) AS requests,
                (SELECT COUNT(*) FROM blood_requests WHERE status='OPEN') AS open_requests,
                (SELECT COUNT(*) FROM donation_history) AS donations,
                (SELECT COALESCE(SUM(units_donated),0) FROM donation_history) AS units_donated`,
      );
      const fulfillment = await pool.query(
        `SELECT COALESCE(AVG(EXTRACT(EPOCH FROM (br.updated_at - br.created_at))/3600), 0) AS avg_hours_to_close
         FROM blood_requests br WHERE br.status IN ('COMPLETED','CANCELLED')`,
      );
      const responseRate = await pool.query(
        `SELECT COALESCE(AVG(per_request.c), 0) AS avg_responses_per_request
         FROM (SELECT request_id, COUNT(*) AS c FROM blood_request_responses GROUP BY request_id) per_request`,
      );
      return {
        ...totals.rows[0],
        avg_hours_to_close: Math.round(Number(fulfillment.rows[0].avg_hours_to_close) * 10) / 10,
        avg_responses_per_request: Math.round(Number(responseRate.rows[0].avg_responses_per_request) * 10) / 10,
      };
    });
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
};

module.exports = { forecast, overview };
