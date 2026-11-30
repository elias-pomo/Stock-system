-- Todo producto tiene código interno: a los que no tienen se les asigna el siguiente código
-- automático de 5 dígitos de su negocio, en orden de alta. No cambia el esquema.
WITH last_code AS (
  SELECT "businessId",
         COALESCE(MAX(CASE WHEN sku ~ '^[0-9]{5}$' THEN sku::int END), 0) AS last
  FROM product
  GROUP BY "businessId"
),
numbered AS (
  SELECT p.id,
         l.last + ROW_NUMBER() OVER (PARTITION BY p."businessId" ORDER BY p."createdAt", p.id) AS n
  FROM product p
  JOIN last_code l ON l."businessId" = p."businessId"
  WHERE p.sku IS NULL
)
UPDATE product p
SET sku = LPAD(numbered.n::text, 5, '0')
FROM numbered
WHERE p.id = numbered.id
  AND numbered.n <= 99999;
