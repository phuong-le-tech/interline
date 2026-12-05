-- A cited meeting summary is an AI block with no parent and this role (prompt enhance/v2). NULL for every other block.
ALTER TABLE note_blocks ADD COLUMN ai_role TEXT CHECK (ai_role IS NULL OR ai_role = 'summary');
