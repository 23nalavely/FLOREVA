const { createHash } = require("node:crypto");
const { Pool } = require("pg");

const SHARD_COUNT = Number(process.env.SHARD_COUNT || 3);

const SHARD_HOSTS = [
  process.env.SHARD1_HOST || "shard1",
  process.env.SHARD2_HOST || "shard2",
  process.env.SHARD3_HOST || "shard3",
];

const pools = new Map();

function shardIndex(key, shardCount = SHARD_COUNT) {
  const hex = createHash("md5").update(String(key)).digest("hex").slice(0, 8);
  return Number(BigInt(`0x${hex}`) % BigInt(shardCount));
}

function getPool(index) {
  if (!pools.has(index)) {
    const pool = new Pool({
      host: SHARD_HOSTS[index],
      port: 5432,
      user: process.env.PGUSER || "floreva",
      password: process.env.PGPASSWORD || "floreva",
      database: process.env.PGDATABASE || "floreva",
      max: 10,
      connectionTimeoutMillis: 2000,
    });

    pool.on("error", (error) => {
      console.error(`[shard${index + 1}] pool error:`, error.message);
    });

    pool.on("connect", (client) => {
      client.on("error", (error) => {
        console.error(`[shard${index + 1}] client error:`, error.message);
      });
    });

    pools.set(index, pool);
  }
  return pools.get(index);
}

module.exports = { SHARD_COUNT, SHARD_HOSTS, shardIndex, getPool };
