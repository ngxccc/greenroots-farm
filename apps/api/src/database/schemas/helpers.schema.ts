import { timestamp, uuid } from "drizzle-orm/pg-core";
import { v7 as uuidv7 } from "uuid";

export const primaryKeyUuid = {
  id: uuid()
    .primaryKey()
    .$defaultFn(() => uuidv7()),
};

export const baseTimestamps = {
  createdAt: timestamp({ withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp({ withTimezone: true, mode: "date" })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const softDeleteTimestamp = {
  deletedAt: timestamp({ withTimezone: true, mode: "date" }),
};

export const baseEntity = {
  ...primaryKeyUuid,
  ...baseTimestamps,
};

export const softDeleteEntity = {
  ...baseEntity,
  ...softDeleteTimestamp,
};
