import { Note } from '../../_generated/graphql';
import { NoteData } from '../../models';
import { MapperOutput } from './mapper-output';

function toNote(note: NoteData): Note;
function toNote(note: NoteData | null | undefined): Note | null;
function toNote(note: NoteData | null | undefined): Note | null {
  if (!note) {
    return null;
  }
  const u: MapperOutput<Note> = {
    id: note._id,
    type: note.type,
    ref: note.ref,
    text: note.text,
    title: note.title,

    createdOn: note.createdOn,
    createdBy: note.createdBy,
    updatedOn: note.updatedOn,
    updatedBy: note.updatedBy,
    deletedOn: note.deletedOn,
    deletedBy: note.deletedBy,

    creator: null,
  };
  return u;
}

export const NoteMapper = { toNote };
