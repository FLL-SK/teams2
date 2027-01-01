import React, { useState } from 'react';
import { Box, Button, CheckBox, Spinner, Text } from 'grommet';
import { LabelValue } from '../../../components/label-value';
import { Panel } from '../../../components/panel';
import {
  TeamFragmentFragment,
  GetEventDocument,
  GetEventQuery,
  GetEventQueryVariables,
  GetProgramDocument,
  GetProgramQuery,
  GetProgramQueryVariables,
} from '../../../_generated/graphql';
import { useLazyQuery } from '@apollo/client/react';
import { CheckoutDetails } from './types';
import { InvoiceItemList } from '../../../components/invoice-item-list';
import { LabelValueGroup } from '../../../components/label-value-group';
import { MD } from '../../../components/md';
import { ButtonRow } from '../../../components/button-row';
import { getEventFees } from '../../../utils/get-event-fees';

interface CheckoutReviewProps {
  team: TeamFragmentFragment;
  details: CheckoutDetails;
  /** registrácia na turnaj bez poplatkov nemá poplatky ani adresy (#339) */
  billingRequired: boolean;
  nextStep: () => void;
  prevStep: () => void;
  cancel: () => void;
}

const labelWidth = '180px';

export function CheckoutReview(props: CheckoutReviewProps) {
  const { team, details, billingRequired, nextStep, prevStep, cancel } = props;

  const [fetchProgram, { data: programData, loading: programLoading }] = useLazyQuery<
    GetProgramQuery,
    GetProgramQueryVariables
  >(GetProgramDocument);
  const [fetchEvent, { data: eventData, loading: eventLoading }] = useLazyQuery<
    GetEventQuery,
    GetEventQueryVariables
  >(GetEventDocument);

  const [acceptedProgramTC, setAcceptedProgramTC] = useState<boolean>(false);
  const [acceptedEventTC, setAcceptedEventTC] = useState<boolean>(false);

  React.useEffect(() => {
    if (details.program) {
      void fetchProgram({
        variables: { id: details.program.id ?? details.event?.programId },
      });
    }
  }, [details.program, details.event?.programId, fetchProgram]);

  React.useEffect(() => {
    if (details.event) {
      void fetchEvent({
        variables: { id: details.event.id },
      });
    }
  }, [details.event, fetchEvent]);

  const program = programData?.getProgram;
  const event = eventData?.getEvent;

  const items = React.useMemo(() => {
    const i = event ? getEventFees(event) : (program?.invoiceItems ?? []);
    return i.filter((i) => i.public);
  }, [event, program]);

  if (programLoading || eventLoading) {
    return <Spinner />;
  }

  if (!program) {
    return <Text>Program nebol nájdený</Text>;
  }

  const shipTo = details.shipTo;
  const billTo = details.billTo;

  return (
    <Box gap="medium">
      <Text>Skontrolujte zadané údaje.</Text>
      <Panel title="Registrácia" gap="small">
        <LabelValueGroup labelWidth={labelWidth} direction="row" gap="small">
          <LabelValue label="Tím" value={team.name} />
          <LabelValue label="Program" value={program.name} />
          {event && <LabelValue label="Turnaj" value={event.name} />}
          {!event && (
            <LabelValue
              label="Typ"
              value={
                `${details.type} ` +
                (details.type === 'CLASS_PACK'
                  ? `T:${details.teamsImpacted} D:${details.childrenImpacted} S:${details.setCount}`
                  : '')
              }
            />
          )}
        </LabelValueGroup>
      </Panel>

      {billingRequired && (
        <>
          <Panel title="Poplatky" gap="small">
            <InvoiceItemList items={items} />
            <Box>
              <Text>
                Zobrazené sú vybrané štandardné jednotkové poplatky, cena Vašej registrácie sa určí
                na základe zvoleného počtu tímov, detí, súprav, ako aj pridelených grantov a bude
                uvedená na faktúre.
              </Text>
            </Box>
          </Panel>

          <Panel title="Fakturačná adresa" gap="small">
            {billTo && (
              <Box gap="small">
                <LabelValueGroup labelWidth={labelWidth} direction="row" gap="small">
                  <LabelValue label="Názov/meno" value={billTo.name} />
                  <LabelValue label="Adresa" value={billTo.street} />
                  <LabelValue label="Mesto" value={billTo.city} />
                  <LabelValue label="PSČ" value={billTo.zip} />
                  <LabelValue label="Krajina" value={billTo.countryCode} />

                  <LabelValue label="IČO" value={billTo.companyNumber} />
                  <LabelValue label="DIČ" value={billTo.taxNumber} />
                  <LabelValue label="IČ-DPH" value={billTo.vatNumber} />

                  <LabelValue label="Kontaktná osoba" value={details.billToContact?.name} />
                  <LabelValue label="Telefón" value={details.billToContact?.phone} />
                  <LabelValue label="Email" value={details.billToContact?.email} />
                </LabelValueGroup>
              </Box>
            )}
          </Panel>

          <Panel title="Dodacia adresa" gap="small">
            {details.useBillTo ? (
              <Text>Použijú sa fakturačné údaje</Text>
            ) : shipTo ? (
              <Box gap="small">
                <LabelValueGroup labelWidth={labelWidth} direction="row" gap="small">
                  <LabelValue label="Názov/meno" value={shipTo.name} />
                  <LabelValue label="Adresa" value={shipTo.street} />
                  <LabelValue label="Mesto" value={shipTo.city} />
                  <LabelValue label="PSČ" value={shipTo.zip} />
                  <LabelValue label="Krajina" value={shipTo.countryCode} />

                  <LabelValue label="Kontaktná osoba" value={shipTo.contactName} />
                  <LabelValue label="Telefón" value={shipTo.phone} />
                  <LabelValue label="Email" value={shipTo.email} />
                </LabelValueGroup>
              </Box>
            ) : null}
          </Panel>
        </>
      )}

      <Panel title="Podmienky" gap="small">
        <LabelValue label="Podmienky programu" labelWidth={labelWidth}>
          <Box background="light-2" flex pad="small">
            <MD>
              {program.conditions && program.conditions.length > 0
                ? program.conditions
                : 'Neboli špecifikované žiadne podmienky.'}
            </MD>
          </Box>
        </LabelValue>

        {event && (
          <LabelValue label="Podmienky turnaja" labelWidth={labelWidth}>
            <Box background="light-2" flex pad="small">
              <MD>
                {event.conditions && event.conditions.length > 0
                  ? event.conditions
                  : 'Neboli špecifikované žiadne podmienky.'}
              </MD>
            </Box>
          </LabelValue>
        )}
      </Panel>

      <Box>
        {program.conditions && (
          <CheckBox
            toggle
            label="Akceptujem podmienky programu"
            checked={acceptedProgramTC}
            onChange={({ target }) => setAcceptedProgramTC(target.checked)}
          />
        )}
        {event?.conditions && (
          <CheckBox
            toggle
            label="Akceptujem podmienky turnaja"
            checked={acceptedEventTC}
            onChange={({ target }) => setAcceptedEventTC(target.checked)}
          />
        )}
      </Box>

      <ButtonRow justify="between">
        <Button label="Späť" onClick={prevStep} />
        <Button plain label="Zrušiť" hoverIndicator onClick={cancel} />
        <Button
          primary
          label="Registrovať"
          onClick={nextStep}
          disabled={
            !((acceptedProgramTC || !program.conditions) && (acceptedEventTC || !event?.conditions))
          }
        />
      </ButtonRow>
    </Box>
  );
}
