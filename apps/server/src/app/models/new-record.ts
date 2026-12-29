import { ObjectId } from 'mongodb';

/**
 * Údaje na vytvorenie záznamu – uložený záznam má `_id` vždy, pri novom ho doplní Mongoose. #296
 * Vnorené záznamy (adresa, objednávka, položka cenníka) majú `_id` nepovinné priamo vo svojom type.
 */
export type NewRecord<T extends { _id: ObjectId }> = Omit<T, '_id'> & { _id?: ObjectId };
