import { Box, Button, Spinner, Text } from 'grommet';
import { ProgramTile } from './program-tile';
import {
  ProgramListFragmentFragment,
  GetProgramsQuery,
  GetProgramsQueryVariables,
} from '../../../_generated/graphql';
import { useQuery } from '@apollo/client/react';
import { GetProgramsDocument } from '../../../_generated/graphql';
import { CheckoutDetails } from './types';
import { ButtonRow } from '../../../components/button-row';

interface CheckoutSelectProgramProps {
  details: CheckoutDetails;
  onSubmit: (program: ProgramListFragmentFragment) => void;
  ignorePrograms?: string[];
  nextStep: () => void;
  prevStep: () => void;
  cancel: () => void;
}

export function CheckoutSelectProgram(props: CheckoutSelectProgramProps) {
  const { details, onSubmit, nextStep, prevStep, cancel, ignorePrograms = [] } = props;
  const { data, loading } = useQuery<GetProgramsQuery, GetProgramsQueryVariables>(
    GetProgramsDocument,
    { variables: { filter: { isActive: true } } },
  );

  if (loading) {
    return <Spinner />;
  }

  const programs = data?.getPrograms ?? [];

  return (
    <Box gap="medium">
      <Text>Vyberte program, do ktorého sa chcete prihlásiť:</Text>

      {programs.map((program) => (
        <ProgramTile
          key={program.id}
          program={program}
          onClick={() => onSubmit(program)}
          selected={details.program?.id === program.id}
          disabled={
            (program.maxTeams && program.regCount >= program.maxTeams) ||
            ignorePrograms.find((p) => p === program.id)
              ? true
              : false
          }
          showNotice
        />
      ))}
      <ButtonRow justify="between">
        <Button label="Späť" onClick={prevStep} />
        <Button plain label="Zrušiť" hoverIndicator onClick={cancel} />
        <Button primary label="Pokračovať" onClick={nextStep} disabled={!details.program?.id} />
      </ButtonRow>
    </Box>
  );
}
