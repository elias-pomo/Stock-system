-- Tope de descuento del vendedor: arranca en 10% (decisión Fase 4). Los negocios creados antes
-- guardaron 0 por defecto cuando todavía no había ventas, así que se lleva a 10.
UPDATE business
SET settings = jsonb_set(settings::jsonb, '{maxSellerDiscountPercent}', '10'::jsonb)
WHERE COALESCE((settings::jsonb ->> 'maxSellerDiscountPercent')::int, 0) = 0;
