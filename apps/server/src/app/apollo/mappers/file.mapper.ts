import { FileData } from '../../models';
import { File } from '../../_generated/graphql';
import { MapperOutput, resolvedByField } from './mapper-output';

function toFile(file: FileData): File;
function toFile(file: FileData | null | undefined): File | null;
function toFile(file: FileData | null | undefined): File | null {
  if (!file) {
    return null;
  }
  const u: MapperOutput<File> = {
    id: file._id,
    type: file.type,
    name: file.name,
    size: file.size,
    contentType: file.contentType,
    updatedOn: file.updatedOn,
    storagePath: file.storagePath,

    url: resolvedByField(),
  };
  return u;
}

export const FileMapper = { toFile };
