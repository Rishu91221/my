-- @mention alerts (blueprint section 18). Adds the 'mention' kind to the preference check from 0019.
ALTER TABLE "notification_preferences" DROP CONSTRAINT IF EXISTS "notification_preferences_kind_check";
--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_kind_check" CHECK ("kind" IN ('direct_message', 'channel_message', 'project_message', 'meeting_invite', 'meeting_cancelled', 'mention'));
