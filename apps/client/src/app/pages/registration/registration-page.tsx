import React from 'react';
import { Box, Button, Paragraph, Spinner, Text, TextArea } from 'grommet';
import { useParams } from 'react-router';
import { useAppUser } from '../../components/app-user/use-app-user';
import { BasePage } from '../../components/base-page';
import { ErrorPage } from '../../components/error-page';
import { Panel, PanelGroup } from '../../components/panel';
import {
  CreateNoteDocument,
  CreateNoteMutation,
  CreateNoteMutationVariables,
  AddTagsToTeamDocument,
  AddTagsToTeamMutation,
  AddTagsToTeamMutationVariables,
  GetRegistrationDocument,
  GetRegistrationQuery,
  GetRegistrationQueryVariables,
  GetNotesDocument,
  GetNotesQuery,
  GetNotesQueryVariables,
  RemoveTagsFromTeamDocument,
  RemoveTagsFromTeamMutation,
  RemoveTagsFromTeamMutationVariables,
  Address,
  OrderInput,
  UpdateRegistrationFoodOrderDocument,
  UpdateRegistrationFoodOrderMutation,
  UpdateRegistrationFoodOrderMutationVariables,
  RemoveRegistrationFoodOrderDocument,
  RemoveRegistrationFoodOrderMutation,
  RemoveRegistrationFoodOrderMutationVariables,
} from '../../_generated/graphql';
import { useMutation, useQuery } from '@apollo/client/react';

import { TagList } from '../../components/tag-list';
import { NoteList } from '../../components/note-list';
import { FieldTeamSize } from '../registrations/components/field-teamSize';

import { PanelRegistrationShipping } from './components/panel-shipping';
import { PanelRegistrationBilling } from './components/panel-billing';
import { PanelRegistrationInvoiceItems } from './components/panel-invoice-items';
import { PanelRegistrationDetails } from './components/panel-details';
import { CoachList } from '../team/components/coach-list';
import { RegistrationFilesPanel } from './components/registration-files';

import { LabelValue } from '../../components/label-value';
import { OrderItemList2 } from '../../components/order-item-list2';
import { useNotification } from '../../components/notifications/notification-provider';
import { fullAddress } from '../../utils/format-address';
import { formatContact } from '../../utils/format-contact';
import { emptyOrder, FoodOrderModal } from '../../components/food-order-modal';
import { handleMutationErrors } from '../../utils/handle_mutation_error';
import { YesNoDialog } from '../../components/dialogs/yes-no-dialog';
import { ButtonRow } from '../../components/button-row';

const columnWidth = '460px';

export function RegistrationPage() {
  const { id } = useParams();
  const { isAdmin, isTeamCoach, isEventManager, userLoading } = useAppUser();
  const { notify } = useNotification();
  const [showFoodOrderModal, setShowFoodOrderModal] = React.useState(false);
  const [confirmFoodOrderRemove, setConfirmFoodOrderRemove] = React.useState(false);

  const [removeTag] = useMutation<RemoveTagsFromTeamMutation, RemoveTagsFromTeamMutationVariables>(
    RemoveTagsFromTeamDocument,
    {
      onError: (e) => notify.error('Nepodarilo sa odobrať štítok.', e.message),
    },
  );
  const [addTag] = useMutation<AddTagsToTeamMutation, AddTagsToTeamMutationVariables>(
    AddTagsToTeamDocument,
    {
      onError: (e) => notify.error('Nepodarilo sa pridať štítok.', e.message),
    },
  );

  const [removeOrder] = useMutation<
    RemoveRegistrationFoodOrderMutation,
    RemoveRegistrationFoodOrderMutationVariables
  >(RemoveRegistrationFoodOrderDocument, {
    onError: (e) => notify.error('Nepodarilo sa zrušiť objednávku jedla.', e.message),
  });

  const [updateOrder] = useMutation<
    UpdateRegistrationFoodOrderMutation,
    UpdateRegistrationFoodOrderMutationVariables
  >(UpdateRegistrationFoodOrderDocument, {
    onCompleted: (d) =>
      handleMutationErrors(
        d.updateRegistrationFoodOrder,
        'Nepodarilo sa upraviť objednávku jedla.',
        notify.error,
      ),
    onError: (e) => notify.error('Nepodarilo sa upraviť objednávku jedla.', e.message),
  });

  const {
    data: regData,
    loading: regLoading,
    error: regDataError,
    refetch: regRefetch,
  } = useQuery<GetRegistrationQuery, GetRegistrationQueryVariables>(GetRegistrationDocument, {
    variables: { id: id ?? '' },
    skip: !id,
  });

  const {
    data: notesData,
    loading: notesLoading,
    refetch: notesRefetch,
  } = useQuery<GetNotesQuery, GetNotesQueryVariables>(GetNotesDocument, {
    variables: { type: 'registration', ref: id ?? '' },
    skip: !id,
  });

  const [createNote] = useMutation<CreateNoteMutation, CreateNoteMutationVariables>(
    CreateNoteDocument,
    { onCompleted: () => void notesRefetch() },
  );

  const reg = regData?.getRegistration;
  const invoiceItems = reg?.invoiceItems ?? [];

  const handleOrder = React.useCallback(
    (data: {
      note?: string | null;
      items: {
        productId: string;
        name: string;
        quantity: number;
        unitPrice: number;
        price: number;
      }[];
      billTo: Address;
      shipTo?: Address | null;
    }) => {
      if (!reg) {
        return;
      }

      const o: OrderInput = {
        note: data.note,
        items: data.items.map((item) => ({
          productId: item.productId,
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          price: item.price,
        })),
        billTo: { ...data.billTo },
      };
      if (data.shipTo) {
        o.shipTo = { ...data.shipTo };
      }

      void updateOrder({
        variables: {
          id: reg.id,
          order: o,
        },
      });
    },
    [reg, updateOrder],
  );

  const canOrderFood = React.useMemo(() => {
    const today = new Date().toISOString().substring(0, 10);
    if (
      reg &&
      (reg.canceledOn ||
        !reg.confirmedOn ||
        !reg.event ||
        reg.foodOrder?.invoicedOn ||
        !reg.event.foodOrderEnabled ||
        (reg.event.foodOrderDeadline && reg.event.foodOrderDeadline < today))
    ) {
      return false;
    }

    return true;
  }, [reg]);

  if (!id || (regDataError && !regLoading)) {
    return <ErrorPage title="Chyba pri získavaní dát o registrácii." />;
  }

  if (!regLoading && regData && !reg) {
    return <ErrorPage title="Registrácia sa nenašla." />;
  }

  if (!userLoading && !regLoading && !isAdmin() && !isTeamCoach(reg?.teamId)) {
    return <ErrorPage title="Nemáte oprávnenie k tejto stránke." />;
  }

  return (
    <BasePage title={`Registrácia ${reg?.event ? 'na turnaj' : 'do programu'}`}>
      {regLoading || !reg ? (
        <Spinner />
      ) : (
        <>
          {reg.canceledOn && (
            <Box direction="row" gap="medium" pad="medium">
              <Text color="red">Táto registrácia bola zrušená.</Text>
            </Box>
          )}

          <Box direction="row" gap="small" wrap>
            <PanelGroup width="1000px">
              <PanelRegistrationDetails
                registration={reg}
                columnWidth={columnWidth}
                readOnly={!!reg.canceledOn}
              />

              {reg.event && (
                <Panel title="Účasť" wrap direction="column" gap="small">
                  <FieldTeamSize
                    registration={reg}
                    readOnly={!!reg.canceledOn}
                    labelWidth="350px"
                  />
                  {reg.program.maxTeamSize &&
                  reg.girlCount + reg.boyCount > reg.program.maxTeamSize ? (
                    <Paragraph color="status-critical">
                      Počet detí v tíme je väčší ako dovoľujú pravidlá programu. Maximálna veľkosť
                      tímu je {reg.program.maxTeamSize}. Na turnaji sa môže súťažne zúčastniť iba
                      povolený počet detí. Ostatní sa môžu zúčastniť ako diváci.
                    </Paragraph>
                  ) : null}
                  {!reg.foodOrder && <Text>Táto registrácia nemá žiadne stravovanie. </Text>}
                  {reg.foodOrder && (
                    <Box gap="small">
                      <Text weight="bold">Stravovanie</Text>
                      <OrderItemList2 order={reg.foodOrder} editable={false} />
                      <LabelValue label="Poznámka k stravovaniu" labelWidth="300px">
                        <TextArea readOnly value={reg.foodOrder.note ?? undefined} />
                      </LabelValue>
                      <LabelValue
                        label="Fakturačná adresa"
                        labelWidth="300px"
                        value={fullAddress(reg.foodOrder.billTo)}
                      />

                      <LabelValue
                        label="Fakturačný kontakt"
                        labelWidth="300px"
                        value={formatContact(reg.foodOrder.billTo)}
                      />
                    </Box>
                  )}
                  <ButtonRow>
                    <Button
                      size="small"
                      label={
                        reg.foodOrder && reg.foodOrder.items.length > 0 ? 'Upraviť' : 'Objednať'
                      }
                      onClick={() => setShowFoodOrderModal(true)}
                      disabled={!canOrderFood && !isAdmin() && !isEventManager(reg.event.id)}
                    />
                    <Button
                      size="small"
                      label="Zrušiť objednávku"
                      onClick={() => setConfirmFoodOrderRemove(true)}
                      disabled={
                        !reg.foodOrder ||
                        !!reg.foodOrder.invoicedOn ||
                        (!canOrderFood && !isAdmin() && !isEventManager(reg.event.id))
                      }
                    />
                  </ButtonRow>
                </Panel>
              )}

              <Panel title="Súbory" gap="small">
                <RegistrationFilesPanel registrationId={reg.id} regConfirmed={!!reg.confirmedOn} />
              </Panel>

              {isAdmin() && (
                <PanelRegistrationInvoiceItems
                  registration={reg}
                  invoiceItems={invoiceItems}
                  columnWidth={columnWidth}
                  canEdit={isAdmin()}
                  onRefetch={regRefetch}
                  readOnly={!!reg.canceledOn}
                />
              )}

              <PanelRegistrationBilling
                registration={reg}
                columnWidth={columnWidth}
                readOnly={!!reg.canceledOn}
                onUpdate={() => notesRefetch()}
              />

              <PanelRegistrationShipping
                registration={reg}
                columnWidth={columnWidth}
                readOnly={!!reg.canceledOn}
              />
            </PanelGroup>

            <PanelGroup width={{ min: '350px', width: 'auto', max: '400px' }}>
              {(isAdmin() || isTeamCoach(reg.teamId)) && (
                <Panel title="Tréneri">
                  <CoachList coaches={reg?.team?.coaches ?? []} canEdit={false} />
                </Panel>
              )}

              {isAdmin() && (
                <Panel title="Štítky tímu">
                  <Box direction="row" wrap>
                    <TagList
                      tags={reg.team.tags}
                      onRemove={(tagId) =>
                        removeTag({ variables: { teamId: reg.team.id, tagIds: [tagId] } })
                      }
                      onAdd={(tag) =>
                        addTag({ variables: { teamId: reg.team.id, tagIds: [tag.id] } })
                      }
                    />
                  </Box>
                </Panel>
              )}
              {isAdmin() && (
                <Panel title="Poznámky">
                  {notesLoading ? (
                    <Spinner />
                  ) : (
                    <NoteList
                      disabled={!!reg.canceledOn}
                      notes={notesData?.getNotes}
                      limit={20}
                      onCreate={(text) =>
                        createNote({
                          variables: { input: { type: 'registration', ref: id, text } },
                        })
                      }
                    />
                  )}
                </Panel>
              )}
            </PanelGroup>
          </Box>
          {showFoodOrderModal && (
            <FoodOrderModal
              availableItems={reg?.event?.foodTypes ?? []}
              order={reg.foodOrder ?? { ...emptyOrder, billTo: { ...reg.billTo } }}
              onClose={() => setShowFoodOrderModal(false)}
              onOrder={(data) => {
                setShowFoodOrderModal(false);
                handleOrder(data);
              }}
            />
          )}

          {confirmFoodOrderRemove && (
            <YesNoDialog
              title="Zrušiť objednávku jedla"
              message="Naozaj chcete zrušiť objednávku jedla?"
              onYes={async () => {
                const r = await removeOrder({ variables: { id: reg.id } });
                // predtým „zrušená“ aj po chybe (onError) alebo s chybou v payloade (#298)
                if (
                  !r.error &&
                  !handleMutationErrors(
                    r.data?.removeRegistrationFoodOrder,
                    'Nepodarilo sa zrušiť objednávku jedla.',
                    notify.error,
                  )
                ) {
                  notify.info('Objednávka jedla bola zrušená.');
                }
              }}
              onClose={() => setConfirmFoodOrderRemove(false)}
            />
          )}
        </>
      )}
    </BasePage>
  );
}
