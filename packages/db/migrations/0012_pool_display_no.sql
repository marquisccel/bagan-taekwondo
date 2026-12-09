ALTER TABLE "pool" ADD COLUMN "display_no" integer;--> statement-breakpoint
ALTER TABLE "pool" ADD CONSTRAINT "pool_display_no_ck" CHECK ("pool"."display_no" is null or "pool"."display_no" >= 1);
--> statement-breakpoint
-- A printed number is presentation only. Changing nothing but display_no of a match or pool is
-- allowed at any lifecycle stage, so the team can still fix a number right before the PDF.
CREATE OR REPLACE FUNCTION revision_content_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  rev uuid;
  state revision_lifecycle;
BEGIN
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME IN ('match', 'pool')
     AND (to_jsonb(NEW) - 'display_no') = (to_jsonb(OLD) - 'display_no') THEN
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME <> 'bracket_slot' THEN
    IF TG_OP = 'UPDATE' AND NEW.revision_id IS DISTINCT FROM OLD.revision_id THEN
      PERFORM bagantkd_raise('REVISION_CONTENT_FROZEN', 'rows cannot move between revisions');
    END IF;
  END IF;
  IF TG_TABLE_NAME = 'bracket_slot' THEN
    IF TG_OP = 'DELETE' THEN
      SELECT b.revision_id INTO rev FROM bracket b WHERE b.id = OLD.bracket_id;
    ELSE
      SELECT b.revision_id INTO rev FROM bracket b WHERE b.id = NEW.bracket_id;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    rev := OLD.revision_id;
  ELSE
    rev := NEW.revision_id;
  END IF;
  SELECT lifecycle INTO state FROM draw_revision WHERE id = rev;
  IF state IS DISTINCT FROM 'DRAFT' THEN
    PERFORM bagantkd_raise('REVISION_CONTENT_FROZEN', format('%s on %s: revision %s is %s', TG_OP, TG_TABLE_NAME, rev, state));
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END $$;
