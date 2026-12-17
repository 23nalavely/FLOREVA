# FLOREVA

FLOREVA adalah aplikasi web demonstrasi e-commerce toko bunga yang menggunakan **tiga database PostgreSQL terpisah (shard)**. Aplikasi ini mengelola katalog produk, pelanggan, pesanan, stok, dan transaksi dengan pendekatan database terdistribusi.

Backend Node.js berperan sebagai pengarah query sekaligus koordinator transaksi antar-shard. Seluruh layanan dijalankan menggunakan Docker Compose dalam satu mesin.

> Data produk dan transaksi pada proyek ini merupakan simulasi akademik untuk kebutuhan demonstrasi sistem database terdistribusi.

## Arsitektur

- **shard1, shard2, shard3** — PostgreSQL 16, masing-masing memiliki penyimpanan data terpisah.
- **api** — Node.js + Express, melayani frontend dan melakukan query/transaksi ke shard.
- **frontend** — HTML, CSS, dan JavaScript statis yang disajikan oleh API.
- **Docker Compose** — menjalankan seluruh container dan network internal.

## Prasyarat

- Docker Desktop
- PowerShell atau terminal lain
- Port `3000` tersedia

## Menjalankan Aplikasi

```powershell
cd C:\Floreva
docker compose up -d
docker compose --profile tools run --rm seed
```

Setelah semua container berjalan, buka:

```text
http://localhost:3000
```

Cek status container:

```powershell
docker compose ps
```

Pastikan `floreva-api` dan `floreva-shard1`, `floreva-shard2`, `floreva-shard3` berstatus `Up`/`healthy`.

> Jika image API belum dibuat atau kode berubah, jalankan `docker compose up -d --build`.

## Reset Data

Perintah berikut menghapus seluruh volume database, menjalankan ulang container, lalu mengisi data seed:

```powershell
docker compose down -v
docker compose up -d
docker compose --profile tools run --rm seed
```

> `docker compose down -v` bersifat destruktif: semua data pada ketiga shard akan dihapus.

## Endpoint API

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| GET | `/customers/:id` | Membaca satu customer dari shard yang sesuai (`X-Shard-Used`). |
| GET | `/customers` | Scatter-gather seluruh customer dari ketiga shard. |
| GET | `/products` | Scatter-gather katalog produk dari ketiga shard. |
| GET | `/reports/sales-by-city` | Agregasi penjualan per kota dari partial aggregate tiap shard. |
| POST | `/orders` | Checkout lintas shard menggunakan Saga Pattern dan kompensasi stok. |

Contoh:

```powershell
Invoke-RestMethod http://localhost:3000/products
Invoke-RestMethod http://localhost:3000/customers/7
Invoke-RestMethod http://localhost:3000/reports/sales-by-city
```

## Strategi Fragmentasi

- Hash MD5 digunakan pada application layer.
- Indeks shard = 8 digit pertama MD5(key) sebagai bilangan bulat 32-bit, lalu `mod SHARD_COUNT`.
- `products` di-shard berdasarkan `product_id`.
- `customers`, `orders`, dan `order_items` di-shard berdasarkan `customer_id` agar riwayat pesanan tetap berada di satu shard.
- `categories` direplikasi utuh ke ketiga shard sebagai tabel referensi.

## Struktur Proyek

```text
Floreva/
├── Asset/                  # Gambar produk
├── db/init/01-schema.sql   # Skema tabel dan data kategori
├── lib/shard.js            # Koneksi shard dan fungsi shardIndex
├── scripts/seed.js         # Pengisian data simulasi
├── server/
│   ├── index.js            # API Express
│   ├── orders.js           # Saga Pattern dan kompensasi
│   └── queries.js          # Query satu shard, scatter-gather, agregasi
├── Dockerfile
├── docker-compose.yml
├── index.html
├── package.json
├── script.js
└── styles.css
```

## Catatan

- Checkout pada demo website menggunakan `customer_id = 7` yang berada di shard1.
- Kredensial database (`floreva` / `floreva`) hanya untuk lingkungan demo lokal.
- Aplikasi ini tidak ditujukan untuk produksi.
