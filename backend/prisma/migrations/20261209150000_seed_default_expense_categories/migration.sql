INSERT INTO "Category" ("id", "name", "isDefault", "userId")
SELECT
    gen_random_uuid(),
    defaults."name",
    TRUE,
    NULL
FROM (
    VALUES
        ('Food & Dining'),
        ('Transportation'),
        ('Entertainment'),
        ('Education'),
        ('Utilities & Bills'),
        ('Healthcare'),
        ('Shopping & Tech'),
        ('Other')
) AS defaults("name")
WHERE NOT EXISTS (
    SELECT 1
    FROM "Category" AS existing
    WHERE existing."userId" IS NULL
      AND existing."isDefault" = TRUE
      AND LOWER(existing."name") = LOWER(defaults."name")
);
