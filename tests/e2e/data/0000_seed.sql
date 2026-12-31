-- Invented data for browser tests. Times are relative to the run.
INSERT INTO products (id, kind, name, first_seen, specs) VALUES
  ('cloud:cx23', 'cloud', 'CX23', unixepoch() - 2592000, '{"arch":"x86","category":"cost_optimized","cores":2,"cpuType":"shared","diskGb":40,"ramGb":4}'),
  ('cloud:cx53', 'cloud', 'CX53', unixepoch() - 2592000, '{"arch":"x86","category":"cost_optimized","cores":16,"cpuType":"shared","diskGb":320,"ramGb":32}'),
  ('dedicated:ax42', 'dedicated', 'AX42', unixepoch() - 2592000, '{"cores":8,"cpu":"AMD Ryzen 7 PRO 8700GE","diskGb":1024,"ramGb":64,"storage":"2x 512 GB NVMe","threads":16,"url":"https://www.hetzner.com/dedicated-rootserver/ax42/"}');
INSERT INTO offers (product_id, location, available, listed, price_monthly, price_hourly, setup, traffic_tb, traffic_price, first_seen, updated_at) VALUES
  ('cloud:cx23', 'fsn1', 1, 1, 6, 0.0096, 0, 20, 1, unixepoch() - 2592000, unixepoch() - 86400),
  ('cloud:cx23', 'hel1', 0, 1, 5, 0.008, 0, 20, 1, unixepoch() - 2592000, unixepoch() - 86400),
  ('cloud:cx53', 'fsn1', 0, 1, 29.49, 0.047, 0, 20, 1, unixepoch() - 2592000, unixepoch() - 86400),
  ('dedicated:ax42', 'fsn1', 1, 1, 100, NULL, 120, NULL, NULL, unixepoch() - 2592000, unixepoch() - 86400);
INSERT INTO changes (product_id, location, field, old_value, new_value, at) VALUES
  ('cloud:cx23', 'fsn1', 'priceMonthly', NULL, 5, unixepoch() - 2592000),
  ('cloud:cx23', 'hel1', 'priceMonthly', NULL, 5, unixepoch() - 2592000),
  ('cloud:cx23', 'fsn1', 'available', NULL, 0, unixepoch() - 2592000),
  ('cloud:cx23', 'hel1', 'available', NULL, 1, unixepoch() - 2592000),
  ('cloud:cx23', 'fsn1', 'available', 0, 1, unixepoch() - 1296000),
  ('cloud:cx23', 'hel1', 'available', 1, 0, unixepoch() - 86400),
  ('cloud:cx23', 'fsn1', 'priceMonthly', 5, 6, unixepoch() - 864000),
  ('dedicated:ax42', 'fsn1', 'priceMonthly', NULL, 100, unixepoch() - 2592000),
  ('dedicated:ax42', 'fsn1', 'setup', NULL, 120, unixepoch() - 2592000);
INSERT INTO source_gaps (source, "from", "to") VALUES ('cloud', unixepoch() - 1900000, unixepoch() - 1700000);
INSERT INTO tax_rates (code, country, rate) VALUES ('DE', 'Germany', 19);
INSERT INTO sources (name, items, failures, last_ok_at) VALUES ('cloud', 2, 0, unixepoch()), ('auction', 8, 0, unixepoch());
-- Seven alike servers at 100 to 160 EUR and one very different one.
WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 6)
INSERT INTO auction_servers (id, bandwidth, config_key, cpu, cpu_count, cpu_slug, datacenter, ecc, first_price, first_seen, fixed, hdd, hdd_gb, inic, ipv4_price, location, next_drop_at, nvme, nvme_gb, price, price_since, price_usd, ram_gb, sata, sata_gb, setup)
SELECT 1000 + i, 1000, 'same', 'Intel Core i7-8700', 1, 'intel-core-i7-8700', 'FSN1-DC1', 0, 180, unixepoch() - 864000, 0, '[]', 0, 0, 1.7, 'fsn1', unixepoch() + 7200, '[1024,1024]', 2048, 100 + i * 10, unixepoch() - 3600, 110 + i * 10, 64, '[]', 0, 0 FROM n;
INSERT INTO auction_servers (id, bandwidth, config_key, cpu, cpu_count, cpu_slug, datacenter, ecc, first_price, first_seen, fixed, hdd, hdd_gb, inic, ipv4_price, location, next_drop_at, nvme, nvme_gb, price, price_since, price_usd, ram_gb, sata, sata_gb, setup) VALUES
  (2000, 1000, 'epyc', 'AMD EPYC 7502P', 1, 'amd-epyc-7502p', 'HEL1-DC2', 1, 500, unixepoch() - 864000, 1, '[]', 0, 0, 1.7, 'hel1', NULL, '[1920]', 1920, 500, unixepoch() - 864000, 560, 256, '[]', 0, 0);
INSERT INTO auction_prices (server_id, at, price) SELECT id, first_seen, first_price FROM auction_servers;
INSERT INTO auction_prices (server_id, at, price) SELECT id, price_since, price FROM auction_servers WHERE id < 2000;
-- Thirty days of daily lows for the seven alike servers.
WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 29)
INSERT INTO auction_daily (config_key, day, lowest, count)
SELECT 'same', (unixepoch() / 86400 - i) * 86400, 110 + (i % 5) * 4, 7 FROM n;
