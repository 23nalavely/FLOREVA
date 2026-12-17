const crypto = require("node:crypto");
const { SHARD_COUNT, shardIndex, getPool } = require("../lib/shard");

class HttpError extends Error {
  constructor(status, message, details = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new HttpError(400, "items must be a non-empty array");
  }

  const merged = new Map();

  for (const raw of rawItems) {
    if (!raw || typeof raw.product_id !== "string" || raw.product_id.length === 0) {
      throw new HttpError(400, "Each item needs a product_id");
    }

    const qty = Number(raw.qty);

    if (!Number.isInteger(qty) || qty < 1) {
      throw new HttpError(400, "Each item needs a positive integer qty");
    }

    merged.set(raw.product_id, (merged.get(raw.product_id) || 0) + qty);
  }

  return [...merged.entries()].map(([product_id, qty]) => ({ product_id, qty }));
}

function groupByShard(items) {
  const groups = new Map();

  for (const item of items) {
    const index = shardIndex(item.product_id, SHARD_COUNT);
    if (!groups.has(index)) groups.set(index, []);
    groups.get(index).push(item);
  }

  return [...groups.entries()].sort((a, b) => a[0] - b[0]);
}

async function fetchCustomer(customerId) {
  const index = shardIndex(customerId, SHARD_COUNT);
  const { rows } = await getPool(index).query(
    "SELECT customer_id::int AS customer_id FROM customers WHERE customer_id = $1",
    [customerId]
  );

  if (rows.length === 0) {
    throw new HttpError(404, "Customer not found");
  }

  return index;
}

async function reserveShard(shard, items) {
  const client = await getPool(shard).connect();
  const reserved = [];

  try {
    await client.query("BEGIN");

    const sorted = [...items].sort((a, b) => a.product_id.localeCompare(b.product_id));

    for (const item of sorted) {
      const { rows } = await client.query(
        `UPDATE products
         SET stock = stock - $1
         WHERE product_id = $2 AND stock >= $1
         RETURNING name, price::float8 AS price`,
        [item.qty, item.product_id]
      );

      if (rows.length === 0) {
        const exists = await client.query(
          "SELECT 1 FROM products WHERE product_id = $1",
          [item.product_id]
        );

        if (exists.rows.length === 0) {
          throw new HttpError(404, `Product not found: ${item.product_id}`, {
            product_id: item.product_id,
          });
        }

        throw new HttpError(409, `Insufficient stock for ${item.product_id}`, {
          product_id: item.product_id,
        });
      }

      reserved.push({
        shard,
        product_id: item.product_id,
        name: rows[0].name,
        price: rows[0].price,
        qty: item.qty,
      });
    }

    await client.query("COMMIT");
    return reserved;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function compensateShard(shard, items) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const client = await getPool(shard).connect();

      try {
        await client.query("BEGIN");

        for (const item of items) {
          await client.query(
            "UPDATE products SET stock = stock + $1 WHERE product_id = $2",
            [item.qty, item.product_id]
          );
        }

        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }

      return;
    } catch (error) {
      if (attempt === 3) {
        console.error(
          `[saga] Compensation failed on shard${shard + 1} after ${attempt} attempts:`,
          error.message
        );
        return;
      }

      console.error(
        `[saga] Compensation attempt ${attempt} failed on shard${shard + 1}, retrying...`
      );
      await sleep(200 * attempt);
    }
  }
}

async function compensate(reservedItems) {
  const byShard = new Map();

  for (const item of reservedItems) {
    if (!byShard.has(item.shard)) byShard.set(item.shard, []);
    byShard.get(item.shard).push(item);
  }

  for (const [shard, items] of byShard) {
    await compensateShard(shard, items);
  }
}

async function insertOrder(customerShard, order) {
  const client = await getPool(customerShard).connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `INSERT INTO orders (order_id, customer_id, status, total)
       VALUES ($1, $2, $3, $4)`,
      [order.order_id, order.customer_id, "confirmed", order.total]
    );

    for (const item of order.items) {
      await client.query(
        `INSERT INTO order_items (order_id, customer_id, product_id, product_name, qty, price)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [order.order_id, order.customer_id, item.product_id, item.name, item.qty, item.price]
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function placeOrder({ customer_id, items }) {
  const customerId = Number(customer_id);

  if (!Number.isInteger(customerId) || customerId < 1) {
    throw new HttpError(400, "customer_id must be a positive integer");
  }

  const normalized = normalizeItems(items);
  const customerShard = await fetchCustomer(customerId);
  const groups = groupByShard(normalized);

  const reserved = [];
  const touchedShards = new Set();

  try {
    for (const [shard, shardItems] of groups) {
      touchedShards.add(shard);
      const reservedShard = await reserveShard(shard, shardItems);
      reserved.push(...reservedShard);
    }

    const total = reserved.reduce((sum, item) => sum + item.price * item.qty, 0);
    const order = {
      order_id: crypto.randomUUID(),
      customer_id: customerId,
      total,
      items: reserved,
    };

    await insertOrder(customerShard, order);

    const shards = [...new Set([customerShard, ...touchedShards])].sort((a, b) => a - b);

    return { order, shards };
  } catch (error) {
    if (reserved.length > 0) {
      console.error(`[saga] Compensating ${reserved.length} reserved item(s)...`);
      await compensate(reserved);
    }

    throw error;
  }
}

module.exports = { HttpError, placeOrder };
