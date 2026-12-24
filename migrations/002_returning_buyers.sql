-- Returning buyers may verify from Saved or My enquiries without selecting a unit.
ALTER TABLE challenges ALTER COLUMN unit_id DROP NOT NULL;
