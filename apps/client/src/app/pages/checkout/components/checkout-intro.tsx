import { Box, Button, Paragraph, Text } from 'grommet';
import { TeamFragmentFragment } from '../../../_generated/graphql';
import { ButtonRow } from '../../../components/button-row';

interface CheckoutIntroProps {
  team: TeamFragmentFragment;
  regType: 'EVENT' | 'PROGRAM';
  nextStep: () => void;
  prevStep: () => void;
}

export function CheckoutIntro(props: CheckoutIntroProps) {
  const { team, nextStep, prevStep, regType } = props;
  if (!team) {
    return null;
  }
  return (
    <Box gap="medium">
      <Paragraph style={{ maxWidth: '100%' }}>
        Začínate registráciu tímu <Text weight="bold">{team.name} </Text>
        <br />
        Registrácia má nieľkoľko krokov v rámci ktorých si vyberiete
        {regType === 'PROGRAM'
          ? ' program a určíte fakturačnú a adresu na dodanie materiálov.'
          : ' turnaj. Fakturačné údaje budete zadávať, iba ak má turnaj poplatky.'}{' '}
        Pred odoslaním požiadavky na registráciu budete môcť všetky údaje skontrolovať a upraviť.
      </Paragraph>
      <ButtonRow justify="between">
        <Button label="Späť" onClick={prevStep} />
        <Button primary label="Pokračovať" onClick={nextStep} />
      </ButtonRow>
    </Box>
  );
}
