import { ObjectId } from 'mongodb';

/**
 * Údaje na vytvorenie záznamu – uložený záznam má `_id` vždy, pri novom ho doplní Mongoose. #296
 * Vnorená adresa má `_id` nepovinné priamo vo svojom type, preberá sa zo vstupov bez `_id`.
 */
export type NewRecord<T extends { _id: ObjectId }> = Omit<T, '_id'> & { _id?: ObjectId };
