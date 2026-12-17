const path = require("node:path");
const express = require("express");
const { SHARD_COUNT } = require("../lib/shard");
const { queryOneShard, scatterGather, salesByCity } = require("./queries");
const { placeOrder } = require("./orders");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = path.join(__dirname, "..");

const CUSTOMER_COLUMNS = `customer_id::int AS customer_id, name, email, phone, city, created_at`;
const PRODUCT_COLUMNS = `product_id, name, category_id, price::float8 AS price, stock, image_path, badge`;

app.use(express.json());

app.get("/customers/:id", async (req, res, next) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: "Invalid customer id" });
  }

  try {
    const { index, rows } = await queryOneShard(
      id,
      `SELECT ${CUSTOMER_COLUMNS}
       FROM customers
       WHERE customer_id = $1`,
      [id]
    );

    res.set("X-Shard-Used", `shard${index + 1}`);

    if (rows.length === 0) {
      return res.status(404).json({ error: "Customer not found" });
    }

    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

app.get("/customers", async (req, res, next) => {
  try {
    const rows = await scatterGather(
      `SELECT ${CUSTOMER_COLUMNS}
       FROM customers
       ORDER BY customer_id`
    );

    res.set("X-Shards-Used", String(SHARD_COUNT));
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

app.get("/products", async (req, res, next) => {
  try {
    const rows = await scatterGather(
      `SELECT ${PRODUCT_COLUMNS}
       FROM products
       ORDER BY category_id, product_id`
    );

    res.set("X-Shards-Used", String(SHARD_COUNT));
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

app.get("/reports/sales-by-city", async (req, res, next) => {
  try {
    const rows = await salesByCity();

    res.set("X-Shards-Used", String(SHARD_COUNT));
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

app.post("/orders", async (req, res, next) => {
  try {
    const { order, shards } = await placeOrder(req.body || {});
    const shardNames = shards.map((index) => `shard${index + 1}`);

    res.set("X-Shards-Used", shardNames.join(","));
    res.status(201).json({
      ...order,
      items: order.items.map((item) => ({ ...item, shard: `shard${item.shard + 1}` })),
      shards_used: shardNames,
    });
  } catch (error) {
    next(error);
  }
});

const sendFile = (file) => (req, res) => {
  res.sendFile(path.join(ROOT_DIR, file));
};

app.get("/", sendFile("index.html"));
app.get("/index.html", sendFile("index.html"));
app.get("/styles.css", sendFile("styles.css"));
app.get("/script.js", sendFile("script.js"));
app.use("/Asset", express.static(path.join(ROOT_DIR, "Asset")));

app.use((error, req, res, _next) => {
  console.error(error);

  if (error.status) {
    return res.status(error.status).json({ error: error.message, ...error.details });
  }

  res.status(503).json({ error: "Shard unavailable" });
});

app.listen(PORT, () => {
  console.log(`Floreva API listening on port ${PORT} with ${SHARD_COUNT} shard(s)`);
});
