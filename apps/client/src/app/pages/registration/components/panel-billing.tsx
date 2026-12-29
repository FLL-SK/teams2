import { formatDate } from '@teams2/dateutils';
import { Anchor, Box, Button, Paragraph, Spinner, Text } from 'grommet';
import { useState } from 'react';
import { useAppUser } from '../../../components/app-user/use-app-user';
import { EditAddressDialog } from '../../../components/dialogs/edit-address-dialog';
import { EditCompanyRegDialog } from '../../../components/dialogs/edit-company-reg-dialog';
import { EditContactDialog } from '../../../components/dialogs/edit-contact-dialog';
import { LabelValue } from '../../../components/label-value';
import { LabelValueGroup } from '../../../components/label-value-group';
import { useNotification } from '../../../components/notifications/notification-provider';
import { Panel } from '../../../components/panel';
import { handleMutationErrors } from '../../../utils/handle_mutation_error';
import {
  RegistrationFragmentFragment,
  CreateRegistrationInvoiceDocument,
  CreateRegistrationInvoiceMutation,
  CreateRegistrationInvoiceMutationVariables,
  EmailRegistrationInvoiceDocument,
  EmailRegistrationInvoiceMutation,
  EmailRegistrationInvoiceMutationVariables,
  UpdateRegistrationDocument,
  UpdateRegistrationMutation,
  UpdateRegistrationMutationVariables,
} from '../../../_generated/graphql';
import { useMutation } from '@apollo/client/react';
import { fullAddress } from '../../../utils/format-address';
import { FieldInvoiceIssuedOn } from '../../registrations/components/field-invoiceIssuedOn';
import { FieldPaidOn } from '../../registrations/components/field-paidOn';
import { ButtonRow } from '../../../components/button-row';

interface PanelRegistrationBillingProps {
  registration: RegistrationFragmentFragment;
  columnWidth: string;
  readOnly: boolean;
  onUpdate: () => void;
}

export function PanelRegistrationBilling(props: PanelRegistrationBillingProps) {
  const { registration: reg, columnWidth, readOnly, onUpdate } = props;
  const { isAdmin } = useAppUser();
  const { notify } = useNotification();

  const [editBillToAddress, setEditBillToAddress] = useState(false);
  const [editBillToContact, setEditBillToContact] = useState(false);
  const [editBillToDetails, setEditBillToDetails] = useState(false);

  const [invoiceProcessing, setInvoiceProcessing] = useState<NodeJS.Timeout>();
  const [invoiceBeingSent, setInvoiceBeingSent] = useState<NodeJS.Timeout>();

  const [updateRegistration] = useMutation<
    UpdateRegistrationMutation,
    UpdateRegistrationMutationVariables
  >(UpdateRegistrationDocument, {
    onError: (e) => notify.error('Nepodarilo sa aktualizovať registráciu.', e.message),
  });
  const [createInvoice] = useMutation<
    CreateRegistrationInvoiceMutation,
    CreateRegistrationInvoiceMutationVariables
  >(CreateRegistrationInvoiceDocument, {
    onError: (e) => notify.error('Nepodarilo sa vytvoriť faktúru.', e.message),
  });
  const [emailInvoice] = useMutation<
    EmailRegistrationInvoiceMutation,
    EmailRegistrationInvoiceMutationVariables
  >(EmailRegistrationInvoiceDocument, {
    onError: (e) => notify.error('Nepodarilo sa poslať faktúru.', e.message),
  });

  return (
    <>
      <Panel title="Fakturácia" wrap direction="row" gap="small">
        <Box width={columnWidth}>
          <LabelValueGroup labelWidth="150px" gap="small" direction="row">
            <LabelValue label="Fakturačná adresa">
              <Box>
                <Text>{fullAddress(reg.billTo)}</Text>
                <Anchor
                  disabled={!!reg.invoiceIssuedOn || readOnly}
                  size="small"
                  label="Upraviť"
                  onClick={() => setEditBillToAddress(true)}
                />
              </Box>
            </LabelValue>

            <LabelValue label="IČO" value={reg.billTo.companyNumber} />
            <LabelValue label="DIČ" value={reg.billTo.taxNumber} />
            <LabelValue label="IČ-DPH" value={reg.billTo.vatNumber} />
            <LabelValue label="">
              <Anchor
                disabled={!!reg.invoiceIssuedOn || readOnly}
                size="small"
                label="Upraviť"
                onClick={() => setEditBillToDetails(true)}
              />
            </LabelValue>
          </LabelValueGroup>
        </Box>

        <Box width={columnWidth} gap="small">
          <LabelValueGroup labelWidth="250px" gap="small" direction="row">
            <LabelValue label="Fakturačný kontakt">
              <Box>
                <Paragraph margin={'none'}>
                  {reg.billTo.contactName}
                  <br />
                  {reg.billTo.email}
                  <br />
                  {reg.billTo.phone}
                </Paragraph>
                <Anchor
                  disabled={!!reg.invoiceIssuedOn || readOnly}
                  size="small"
                  label="Upraviť"
                  onClick={() => setEditBillToContact(true)}
                />
              </Box>
            </LabelValue>

            <FieldInvoiceIssuedOn registration={reg} readOnly={readOnly} />
            {invoiceProcessing && (
              <LabelValue label="">
                <Spinner />
              </LabelValue>
            )}
            {/*
            {reg.invoiceRef && (
              <LabelValue label="">
                <Anchor
                  disabled={!reg.invoiceRef || readOnly}
                  size="small"
                  label="Otvoriť"
                  href={appPath.sfShowInvoice(reg.invoiceRef)}
                  target="_blank"
                />
              </LabelValue>
            )}
            */}

            <LabelValue label="Faktúra odoslaná">
              {invoiceBeingSent && <Spinner />}
              {!invoiceBeingSent && (
                <Text>{reg.invoiceSentOn ? formatDate(reg.invoiceSentOn) : '-'}</Text>
              )}
            </LabelValue>

            <FieldPaidOn registration={reg} readOnly={readOnly} />
          </LabelValueGroup>

          {isAdmin() && (
            <ButtonRow width="100%" justify="end">
              <Button
                disabled={!!reg.invoiceIssuedOn || !!invoiceProcessing}
                label="Vytvoriť faktúru"
                onClick={() => {
                  const t = setTimeout(() => setInvoiceProcessing(undefined), 15000);
                  setInvoiceProcessing(t);
                  void createInvoice({
                    variables: { id: reg.id },
                    onCompleted: (data) => {
                      clearTimeout(t);
                      setInvoiceProcessing(undefined);

                      // kódy chýb ako správy pre používateľa (predtým holé kódy, #298)
                      if (
                        !handleMutationErrors(
                          data.createRegistrationInvoice,
                          'Nepodarilo sa vytvoriť faktúru.',
                          notify.error,
                        )
                      ) {
                        notify.info('Faktúra bola vytvorená.');
                      }
                    },
                  });
                }}
              />
              <Button
                disabled={!reg.invoiceIssuedOn || !!invoiceProcessing || !!invoiceBeingSent}
                label="Poslať faktúru"
                onClick={() => {
                  const t = setTimeout(() => setInvoiceBeingSent(undefined), 15000);
                  setInvoiceBeingSent(t);
                  void emailInvoice({
                    variables: { id: reg.id },
                    onCompleted: (data) => {
                      clearTimeout(t);
                      setInvoiceBeingSent(undefined);
                      // predtým „poslaná“ aj pri chybe v payloade (#298)
                      if (
                        !handleMutationErrors(
                          data.emailRegistrationInvoice,
                          'Nepodarilo sa poslať faktúru.',
                          notify.error,
                        )
                      ) {
                        notify.info('Faktúra bola poslaná.');
                      }
                      onUpdate();
                    },
                  });
                }}
              />
            </ButtonRow>
          )}
        </Box>
      </Panel>

      <EditAddressDialog
        show={editBillToAddress}
        address={reg?.billTo}
        onClose={() => setEditBillToAddress(false)}
        onSubmit={(data) =>
          updateRegistration({
            variables: { id: reg.id, input: { billTo: { ...reg.billTo, ...data } } },
          })
        }
      />

      <EditContactDialog
        show={editBillToContact}
        contact={reg.billTo}
        onClose={() => setEditBillToContact(false)}
        onSubmit={(data) =>
          updateRegistration({
            variables: { id: reg.id, input: { billTo: { ...reg.billTo, ...data } } },
          })
        }
      />

      <EditCompanyRegDialog
        show={editBillToDetails}
        companyReg={reg.shipTo}
        onClose={() => setEditBillToDetails(false)}
        onSubmit={(data) =>
          updateRegistration({
            variables: { id: reg.id, input: { billTo: { ...reg.billTo, ...data } } },
          })
        }
      />
    </>
  );
}
