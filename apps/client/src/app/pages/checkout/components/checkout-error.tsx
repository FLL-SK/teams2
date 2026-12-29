import { Box, Button, Text } from 'grommet';
import { TeamFragmentFragment } from '../../../_generated/graphql';
import { CheckoutDetails } from './types';
import { ButtonRow } from '../../../components/button-row';

interface CheckoutErrorProps {
  team?: TeamFragmentFragment;
  details: CheckoutDetails;
  nextStep: () => void;
}

export function CheckoutError(props: CheckoutErrorProps) {
  const { team, nextStep } = props;

  if (!team) {
    return null;
  }

  return (
    <Box gap="medium">
      <Text>Nepodarilo sa odoslať vašu požiadavku. Skúste neskôr, alebo kontaktujte podporu.</Text>

      <ButtonRow justify="between">
        <Button primary label="Dokončiť" onClick={nextStep} />
      </ButtonRow>
    </Box>
  );
}
