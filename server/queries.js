const { SHARD_COUNT, shardIndex, getPool } = require("../lib/shard");

async function queryOneShard(key, sql, params = []) {
  const index = shardIndex(key, SHARD_COUNT);
  const { rows } = await getPool(index).query(sql, params);
  return { index, rows };
}

async function scatterGather(sql, params = []) {
  const results = await Promise.all(
    Array.from({ length: SHARD_COUNT }, (_, index) => getPool(index).query(sql, params))
  );
  return results.flatMap((result) => result.rows);
}

async function salesByCity() {
  const partials = await Promise.all(
    Array.from({ length: SHARD_COUNT }, (_, index) =>
      getPool(index).query(`
        SELECT c.city,
               count(DISTINCT oi.order_id)::int AS orders,
               sum(oi.qty)::int AS items_sold,
               sum(oi.qty * oi.price)::float8 AS revenue
        FROM order_items oi
        JOIN customers c ON c.customer_id = oi.customer_id
        GROUP BY c.city
      `)
    )
  );

  const merged = new Map();

  for (const result of partials) {
    for (const row of result.rows) {
      const current = merged.get(row.city) || {
        city: row.city,
        orders: 0,
        items_sold: 0,
        revenue: 0,
      };
      current.orders += row.orders;
      current.items_sold += row.items_sold;
      current.revenue += row.revenue;
      merged.set(row.city, current);
    }
  }

  return [...merged.values()].sort((a, b) => b.revenue - a.revenue);
}

module.exports = { queryOneShard, scatterGather, salesByCity };
