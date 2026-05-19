import { pgTable, text, timestamp, uuid, integer } from "drizzle-orm/pg-core";

export const conversations = pgTable("conversations", {
  id: uuid("id").primaryKey().defaultRandom(),
  deviceId: text("device_id").notNull(),
  mode: text("mode").notNull(),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  endedAt: timestamp("ended_at"),
  durationSeconds: integer("duration_seconds"),
  recordingPath: text("recording_path"),
});

export const speakerChunks = pgTable("speaker_chunks", {
  id: uuid("id").primaryKey().defaultRandom(),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => conversations.id, { onDelete: "cascade" }),
  speaker: text("speaker").notNull(),
  original: text("original").notNull(),
  translation: text("translation").notNull(),
  committedAt: timestamp("committed_at").notNull(),
  ordinal: integer("ordinal").notNull(),
});

export type Conversation = typeof conversations.$inferSelect;
export type NewConversation = typeof conversations.$inferInsert;
export type SpeakerChunkRow = typeof speakerChunks.$inferSelect;
export type NewSpeakerChunkRow = typeof speakerChunks.$inferInsert;
