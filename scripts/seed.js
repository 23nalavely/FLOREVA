const crypto = require("node:crypto");
const { SHARD_COUNT, SHARD_HOSTS, shardIndex, getPool } = require("../lib/shard");

const TOTAL_SHARDS = SHARD_HOSTS.length;
const TOTAL_CUSTOMERS = 300;

const CITIES = ["Jakarta", "Bandung", "Surabaya", "Yogyakarta", "Medan"];

const PRODUCTS = [
  { product_id: "crimson-lily", name: "Crimson Lily", category_id: 1, price: 685000, stock: 50, image_path: "Asset/hand1.jpg", badge: "Bestseller" },
  { product_id: "ivory-romance", name: "Ivory Romance", category_id: 1, price: 750000, stock: 50, image_path: "Asset/hand2.jpg", badge: "New" },
  { product_id: "blush-whisper", name: "Blush Whisper", category_id: 1, price: 620000, stock: 50, image_path: "Asset/hand3.jpg", badge: null },
  { product_id: "pastel-garden", name: "Pastel Garden", category_id: 1, price: 695000, stock: 50, image_path: "Asset/hand4.jpg", badge: null },
  { product_id: "peony-bloom-box", name: "Peony Bloom Box", category_id: 2, price: 780000, stock: 40, image_path: "Asset/box1.jpg", badge: "Signature" },
  { product_id: "rose-petite", name: "Rosé Petite Box", category_id: 2, price: 650000, stock: 40, image_path: "Asset/box2.jpg", badge: null },
  { product_id: "crimson-bloom-box", name: "Crimson Bloom Box", category_id: 2, price: 850000, stock: 40, image_path: "Asset/box3.jpg", badge: "Bestseller" },
  { product_id: "blush-elegance-box", name: "Blush Elegance Box", category_id: 2, price: 720000, stock: 40, image_path: "Asset/box4.png", badge: null },
  { product_id: "pink-sonata", name: "Pink Sonata", category_id: 3, price: 485000, stock: 60, image_path: "Asset/bouqet1.jpg", badge: "Bestseller" },
  { product_id: "rainbow-garden", name: "Rainbow Garden", category_id: 3, price: 520000, stock: 60, image_path: "Asset/bouqet2.png", badge: "New" },
  { product_id: "blush-serenade", name: "Blush Serenade", category_id: 3, price: 485000, stock: 60, image_path: "Asset/bouqet3.jpg", badge: null },
  { product_id: "rose-lily-dream", name: "Rose Lily Dream", category_id: 3, price: 560000, stock: 60, image_path: "Asset/bouqet4.png", badge: null },
  { product_id: "crochet-lily", name: "Crochet Lily", category_id: 4, price: 395000, stock: 30, image_path: "Asset/Crochet1.jpg", badge: "Handmade" },
  { product_id: "daisy-dream", name: "Daisy Dream", category_id: 4, price: 395000, stock: 30, image_path: "Asset/Crochet2.jpg", badge: null },
  { product_id: "pastel-tulip-crochet", name: "Pastel Tulip Crochet", category_id: 4, price: 425000, stock: 30, image_path: "Asset/Crochet3.png", badge: null },
  { product_id: "tulip-whisper", name: "Tulip Whisper", category_id: 4, price: 410000, stock: 30, image_path: "Asset/Crochet4.png", badge: null },
];

const CUSTOMERS = Array.from({ length: TOTAL_CUSTOMERS }, (_, i) => {
  const id = i + 1;
  return {
    customer_id: id,
    name: `Customer ${id}`,
    email: `customer${id}@floreva.test`,
    phone: `08${String(id).padStart(10, "0")}`,
    city: CITIES[id % CITIES.length],
  };
});

function buildOrder(customer) {
  const id = customer.customer_id;
  const first = PRODUCTS[id % PRODUCTS.length];
  let secondIdx = (id * 7) % PRODUCTS.length;
  if (secondIdx === id % PRODUCTS.length) secondIdx = (secondIdx + 1) % PRODUCTS.length;
  const second = PRODUCTS[secondIdx];

  const items = [
    { product: first, qty: 1 + (id % 2) },
    { product: second, qty: 1 },
  ];
  const total = items.reduce((sum, it) => sum + it.product.price * it.qty, 0);

  return {
    order_id: crypto.randomUUID(),
    customer_id: id,
    status: "completed",
    total,
    created_at: new Date(Date.now() - (id % 90) * 86400000),
    items,
  };
}

async function main() {
  if (!Number.isInteger(SHARD_COUNT) || SHARD_COUNT < 1 || SHARD_COUNT > TOTAL_SHARDS) {
    throw new Error(`SHARD_COUNT must be between 1 and ${TOTAL_SHARDS}`);
  }

  for (let i = 0; i < TOTAL_SHARDS; i++) {
    await getPool(i).query(
      "TRUNCATE order_items, orders, products, customers RESTART IDENTITY CASCADE"
    );
  }

  for (const product of PRODUCTS) {
    const idx = shardIndex(product.product_id, SHARD_COUNT);
    await getPool(idx).query(
      `INSERT INTO products (product_id, name, category_id, price, stock, image_path, badge)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [product.product_id, product.name, product.category_id, product.price, product.stock, product.image_path, product.badge]
    );
  }

  for (const customer of CUSTOMERS) {
    const idx = shardIndex(customer.customer_id, SHARD_COUNT);
    const pool = getPool(idx);

    await pool.query(
      `INSERT INTO customers (customer_id, name, email, phone, city)
       VALUES ($1, $2, $3, $4, $5)`,
      [customer.customer_id, customer.name, customer.email, customer.phone, customer.city]
    );

    const order = buildOrder(customer);
    await pool.query(
      `INSERT INTO orders (order_id, customer_id, status, total, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [order.order_id, order.customer_id, order.status, order.total, order.created_at]
    );

    for (const item of order.items) {
      await pool.query(
        `INSERT INTO order_items (order_id, customer_id, product_id, product_name, qty, price)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [order.order_id, order.customer_id, item.product.product_id, item.product.name, item.qty, item.product.price]
      );
    }
  }

  for (let i = 0; i < TOTAL_SHARDS; i++) {
    const status = i < SHARD_COUNT ? "active" : "inactive";
    const { rows } = await getPool(i).query(`
      SELECT
        (SELECT count(*) FROM customers)   AS customers,
        (SELECT count(*) FROM products)    AS products,
        (SELECT count(*) FROM orders)      AS orders,
        (SELECT count(*) FROM order_items) AS order_items
    `);
    console.log(`shard${i + 1} (${status}):`, rows[0]);
  }

  await Promise.all(Array.from({ length: TOTAL_SHARDS }, (_, i) => getPool(i).end()));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
