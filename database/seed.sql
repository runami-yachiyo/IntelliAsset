-- Run after schema.sql on a NEW database. No user accounts or passwords are seeded.
INSERT INTO roles (role_name, description)
SELECT 'User', 'Personal workspace owner'
WHERE NOT EXISTS (SELECT 1 FROM roles WHERE LOWER(role_name) = 'user');

INSERT INTO categories (category_name, description) VALUES
    ('Electronics', 'Devices and accessories'),
    ('Furniture', 'Furniture and home items'),
    ('Clothing', 'Clothes and personal accessories'),
    ('Books', 'Books and reading materials'),
    ('Other', 'Other personal belongings')
ON CONFLICT (category_name) DO NOTHING;
