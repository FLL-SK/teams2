import { useState } from 'react';
import { Box, Button, Form, Text } from 'grommet';

import { AddressForm } from './address-form';
import { AddressInput } from '../../../_generated/graphql';
import { ButtonRow } from '../../../components/button-row';

interface CheckoutBillToAddressProps {
  address?: AddressInput | null;
  onSubmit: (a: AddressInput) => void;
  nextStep: () => void;
  prevStep: () => void;
  cancel: () => void;
}

type FormDataType = AddressInput;

const emptyForm: FormDataType = {
  name: '',
  street: '',
  city: '',
  zip: '',
  countryCode: '',
  contactName: '',
  email: '',
  phone: '',
  companyNumber: '',
  taxNumber: '',
  vatNumber: '',
};

export function CheckoutBillToAddress(props: CheckoutBillToAddressProps) {
  const { address, onSubmit, nextStep, prevStep, cancel } = props;

  const [formData, setFormData] = useState<FormDataType>(
    address ? { ...emptyForm, ...address } : emptyForm,
  );

  return (
    <Box gap="medium">
      <Text>Zadajte fakturačnú adresu.</Text>
      <Form
        onChange={setFormData}
        onReset={() => setFormData(emptyForm)}
        onSubmit={({ value }) => {
          onSubmit(value);
          nextStep();
        }}
        value={formData}
        messages={{ required: 'Povinný údaj' }}
      >
        <AddressForm hideContact />

        <ButtonRow justify="between">
          <Button label="Späť" onClick={prevStep} />
          <Button plain label="Zrušiť" hoverIndicator onClick={cancel} />
          <Button primary label="Pokračovať" type="submit" />
        </ButtonRow>
      </Form>
    </Box>
  );
}
