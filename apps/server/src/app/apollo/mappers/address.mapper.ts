import { AddressData } from '../../models';
import { Address } from '../../_generated/graphql';
import { MapperOutput } from './mapper-output';

function toAddress(address: AddressData): Address;
function toAddress(address: AddressData | null | undefined): Address | null;
function toAddress(address: AddressData | null | undefined): Address | null {
  if (!address) {
    return null;
  }
  const u: MapperOutput<Address> = {
    id: address._id,
    name: address.name,
    street: address.street,
    city: address.city,
    zip: address.zip,
    countryCode: address.countryCode,
    companyNumber: address.companyNumber,
    vatNumber: address.vatNumber,
    taxNumber: address.taxNumber,
    contactName: address.contactName,
    email: address.email,
    phone: address.phone,
  };
  return u;
}

export const AddressMapper = { toAddress };
