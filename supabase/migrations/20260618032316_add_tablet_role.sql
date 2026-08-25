-- Add 'tablet' role to app_users role check constraint
ALTER TABLE app_users DROP CONSTRAINT IF EXISTS app_users_role_check;
ALTER TABLE app_users ADD CONSTRAINT app_users_role_check 
  CHECK (role IN ('admin', 'user', 'tablet'));

-- Insert a default tablet user
INSERT INTO app_users (username, password, role)
VALUES ('tablet', '123', 'tablet')
ON CONFLICT (username) DO NOTHING;