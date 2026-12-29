import { Address } from '../_generated/graphql';

export const formatPhone = (phoneNo: string | undefined | null) => {
  if (!phoneNo) {
    return '';
  }

  const digits = phoneNo.replace(/\D/g, '');
  // medzinárodný tvar – predvoľba (aj zahraničná) zostáva (#300)
  if (digits && phoneNo.trim().startsWith('+')) {
    return `+${digits}`;
  }

  return digits.replace(/^00/, '+').replace(/^0/, '+421').replace(/^421/, '+421');
};

export const fullAddressNoName = (a?: Omit<Address, '__typename'> | null) =>
  a ? `${a.street}, ${a.city} ${a.zip}` : undefined;
