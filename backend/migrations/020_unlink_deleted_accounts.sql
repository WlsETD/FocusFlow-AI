DELETE FROM line_identities AS identity
USING users AS account
WHERE identity.user_id = account.id AND account.deleted_at IS NOT NULL;

CREATE FUNCTION unlink_deleted_account() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM line_identities WHERE user_id = NEW.id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER unlink_deleted_account
AFTER UPDATE OF deleted_at ON users
FOR EACH ROW
WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
EXECUTE FUNCTION unlink_deleted_account();
