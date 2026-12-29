import React from 'react';
import {
  Box,
  Button,
  Form,
  FormField,
  Grid,
  Paragraph,
  RadioButtonGroup,
  RangeInput,
  Text,
} from 'grommet';

import { RegistrationType } from '../../../_generated/graphql';
import { CheckoutDetails } from './types';
import styled from 'styled-components';
import { ButtonRow } from '../../../components/button-row';

interface CheckoutSelectTypeProps {
  details: CheckoutDetails;
  onSubmit: (details: CheckoutDetails) => void;
  nextStep: () => void;
  prevStep: () => void;
  cancel: () => void;
}

interface FormDataType {
  teams: number;
  children: number;
  setCount: number;
}

const getEmptyForm = (details: CheckoutDetails): FormDataType => ({
  teams: details.teamsImpacted ?? 1,
  children: details.childrenImpacted ?? details.program?.maxTeamSize ?? 2,
  setCount: details.setCount ?? 1,
});

const GridFormField = styled(FormField)<{ area?: string }>`
  grid-area: ${(props) => props.area};
`;

type ProgramRegOption = { label: string; value: RegistrationType };
export function CheckoutSelectType(props: CheckoutSelectTypeProps) {
  const { details, onSubmit, nextStep, prevStep, cancel } = props;
  const [regType, setRegType] = React.useState<RegistrationType>('NORMAL');
  const [formData, setFormData] = React.useState<FormDataType>(getEmptyForm(details));
  const [options, setOptions] = React.useState<ProgramRegOption[]>([]);

  React.useEffect(() => {
    if (details.type) {
      setRegType(details.type);
    }
    if (details.program?.regTypesAllowed) {
      const opts: ProgramRegOption[] = details.program.regTypesAllowed.map((type) => {
        switch (type) {
          case 'NORMAL':
            return { label: 'normálna', value: 'NORMAL' };
          case 'CLASS_PACK':
            return { label: 'class-pack', value: 'CLASS_PACK' };
          default:
            console.warn(`Unknown registration type: ${type}`);
            return { label: type, value: type };
        }
      });
      setOptions(opts);
      if (opts.length === 1) {
        setRegType(opts[0].value);
      }
    }
    setFormData(getEmptyForm(details));
  }, [details]);

  return (
    <Box gap="medium">
      <Text>Vyberte typ registrácie:</Text>

      <RadioButtonGroup
        name="type"
        options={options}
        value={regType}
        onChange={(event) => setRegType(event.target.value as RegistrationType)}
      />

      <Form
        onChange={setFormData}
        onReset={() => setFormData(getEmptyForm(details))}
        onSubmit={({ value }) => {
          const input: CheckoutDetails = { ...details, type: regType };
          if (regType === 'CLASS_PACK') {
            input.teamsImpacted = value.teams;
            input.childrenImpacted = value.children;
            input.setCount = value.setCount;
          }

          onSubmit(input);
          nextStep();
        }}
        value={formData}
        messages={{ required: 'Povinný údaj' }}
      >
        {regType === 'CLASS_PACK' && (
          <Grid columns={['1fr', '1fr']} gap={{ column: 'medium', row: 'none' }}>
            <GridFormField
              name="teams"
              label={`Počet tímov, ktoré sa zapoja do programu v rámci tejto registrácie: ${formData.teams}`}
              required
              area="auto / span 2"
            >
              <Box pad="small">
                <RangeInput name="teams" min={1} max={30} />
                <Paragraph size="small" fill>
                  Počet tímov, ktoré sa zapoja do programu v rámci tejto registrácie. Podujatia
                  (turnaja/festivalu) sa môže zúčastniť jeden z týchto tímov.
                </Paragraph>
              </Box>
            </GridFormField>
            <GridFormField
              name="children"
              label={`Počet detí, ktoré sa zapoja do programu v rámci tejto registrácie: ${formData.children}`}
              required
              area="auto / span 2"
            >
              <Box pad="small">
                <RangeInput name="children" min={2} max={200} />
                <Paragraph size="small" fill>
                  Počet detí, ktoré sa zapoja do programu vrámci tejto registrácie. Súťažne sa
                  podujatia (turnaja/festivalu) môžu zúčastniť iba deti jedného tímu. Nesúťažne môžu
                  prísť všetky.
                </Paragraph>
              </Box>
            </GridFormField>
            <GridFormField
              name="setCount"
              label={`Požadovaný počet súprav: ${formData.setCount}`}
              required
              area="auto / span 2"
            >
              <Box pad="small">
                <RangeInput name="setCount" min={1} max={40} />
                <Paragraph size="small" fill>
                  Počet súprav, ktoré si želáte zakúpiť.
                </Paragraph>
              </Box>
            </GridFormField>
          </Grid>
        )}

        <ButtonRow justify="between">
          <Button label="Späť" onClick={prevStep} />
          <Button plain label="Zrušiť" hoverIndicator onClick={cancel} />
          <Button primary label="Pokračovať" type="submit" />
        </ButtonRow>
      </Form>
    </Box>
  );
}
