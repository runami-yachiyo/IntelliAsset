-- Additive migration. Existing accounts and inventory are preserved.
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS audit_owner_time ON audit_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS warranty_item_end ON warranties(item_id, end_date);
CREATE INDEX IF NOT EXISTS maintenance_item_next ON maintenance(item_id, next_service_date);
CREATE INDEX IF NOT EXISTS items_owner ON items(user_id);
CREATE TABLE IF NOT EXISTS revoked_tokens (
  token_hash TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_usage (
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_usage_owner_time ON ai_usage(user_id, requested_at);

CREATE OR REPLACE FUNCTION log_asset_change() RETURNS TRIGGER AS $$
DECLARE record_data JSONB; previous_data JSONB; owner_id INT; record_id INT;
BEGIN
  IF TG_OP = 'DELETE' THEN record_data := to_jsonb(OLD);
  ELSE record_data := to_jsonb(NEW); END IF;
  IF TG_OP = 'UPDATE' THEN previous_data := to_jsonb(OLD); END IF;
  IF TG_TABLE_NAME = 'items' THEN
    owner_id := (record_data->>'user_id')::int; record_id := (record_data->>'item_id')::int;
  ELSIF TG_TABLE_NAME = 'locations' THEN
    owner_id := (record_data->>'user_id')::int; record_id := (record_data->>'location_id')::int;
  ELSE
    SELECT user_id INTO owner_id FROM items WHERE item_id=(record_data->>'item_id')::int;
    IF TG_TABLE_NAME = 'warranties' THEN record_id := (record_data->>'warranty_id')::int;
    ELSE record_id := (record_data->>'maintenance_id')::int; END IF;
  END IF;
  -- Cascade deletion is represented by the parent item's retained audit snapshot.
  IF owner_id IS NOT NULL THEN
    INSERT INTO audit_logs(user_id,action,entity_type,entity_id,result,details)
    VALUES(owner_id,TG_OP,upper(TG_TABLE_NAME),record_id,'SUCCESS',
      jsonb_build_object('before',previous_data,'record',record_data));
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$ LANGUAGE plpgsql;
DO $$ DECLARE name TEXT; BEGIN
  FOREACH name IN ARRAY ARRAY['items','locations','warranties','maintenance'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS asset_audit ON %I',name);
    EXECUTE format('CREATE TRIGGER asset_audit BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION log_asset_change()',name);
  END LOOP;
END $$;
