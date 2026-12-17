CREATE TABLE categories (
  category_id SMALLINT PRIMARY KEY,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE
);

CREATE TABLE customers (
  customer_id BIGINT PRIMARY KEY,
  name        TEXT NOT NULL,
  email       TEXT NOT NULL,
  phone       TEXT,
  city        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE products (
  product_id  TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  category_id SMALLINT NOT NULL REFERENCES categories(category_id),
  price       NUMERIC(12,2) NOT NULL,
  stock       INTEGER NOT NULL DEFAULT 0,
  image_path  TEXT NOT NULL,
  badge       TEXT
);

CREATE TABLE orders (
  order_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id BIGINT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending',
  total       NUMERIC(12,2) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE order_items (
  order_item_id BIGSERIAL PRIMARY KEY,
  order_id      UUID NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  customer_id   BIGINT NOT NULL,
  product_id    TEXT NOT NULL,
  product_name  TEXT NOT NULL,
  qty           INTEGER NOT NULL CHECK (qty > 0),
  price         NUMERIC(12,2) NOT NULL
);

CREATE INDEX idx_orders_customer_id
  ON orders(customer_id);

CREATE INDEX idx_order_items_order_id
  ON order_items(order_id);

CREATE INDEX idx_products_category_id
  ON products(category_id);

INSERT INTO categories (category_id, name, slug) VALUES
  (1, 'Fresh Bouquets', 'fresh-bouquets'),
  (2, 'Flower Boxes', 'flower-boxes'),
  (3, 'Hand Bouquets', 'hand-bouquets'),
  (4, 'Crochet Blooms', 'crochet-blooms');
