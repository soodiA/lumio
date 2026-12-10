-- +goose Up
-- Accounts moved to Tichi. users is now a mirror of the Tichi profile (same id); passwords and phone
-- numbers are not kept here any more. Accounts made before this cannot log in, so they are soft-deleted
-- (that also frees their usernames).
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
UPDATE users SET is_deleted=TRUE, deleted_at=now() WHERE is_deleted=FALSE;

-- +goose Down
UPDATE users SET is_deleted=FALSE, deleted_at=NULL WHERE password_hash IS NOT NULL;
