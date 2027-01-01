import { Box, Button, Text } from 'grommet';
import { omit } from 'lodash';
import { useMemo, useState } from 'react';
import { EditInvoiceItemDialog } from '../../../components/dialogs/edit-invoice-item-dialog';
import { InvoiceItemList } from '../../../components/invoice-item-list';
import { useNotification } from '../../../components/notifications/notification-provider';
import { Panel } from '../../../components/panel';
import {
  EventFragmentFragment,
  InvoiceItemFragmentFragment,
  CreateInvoiceItemDocument,
  CreateInvoiceItemMutation,
  CreateInvoiceItemMutationVariables,
  DeleteInvoiceItemDocument,
  DeleteInvoiceItemMutation,
  DeleteInvoiceItemMutationVariables,
  UpdateInvoiceItemDocument,
  UpdateInvoiceItemMutation,
  UpdateInvoiceItemMutationVariables,
} from '../../../_generated/graphql';
import { useMutation } from '@apollo/client/react';
import { getEventFeeSource } from '@teams2/common';
import { getEventFees } from '../../../utils/get-event-fees';

interface PanelEventFeesProps {
  event: EventFragmentFragment;
  onChange?: () => void;
  canEdit?: boolean;
  publicOnly: boolean;
}

export function PanelEventFees(props: PanelEventFeesProps) {
  const { event, canEdit, onChange, publicOnly } = props;
  const { notify } = useNotification();

  const [invoiceItemEdit, setInvoiceItemEdit] = useState<InvoiceItemFragmentFragment>();
  const [invoiceItemAdd, setInvoiceItemAdd] = useState<boolean>(false);

  const [createInvoiceItem] = useMutation<
    CreateInvoiceItemMutation,
    CreateInvoiceItemMutationVariables
  >(CreateInvoiceItemDocument, {
    onCompleted: onChange,
    onError: (e) => notify.error('Nepodarilo sa vytvoriť položku faktúry.', e.message),
  });
  const [updateInvoiceItem] = useMutation<
    UpdateInvoiceItemMutation,
    UpdateInvoiceItemMutationVariables
  >(UpdateInvoiceItemDocument, {
    onCompleted: onChange,
    onError: (e) => notify.error('Nepodarilo sa aktualizovať položku faktúry.', e.message),
  });
  const [deleteInvoiceItem] = useMutation<
    DeleteInvoiceItemMutation,
    DeleteInvoiceItemMutationVariables
  >(DeleteInvoiceItemDocument, {
    onCompleted: onChange,
    onError: (e) => notify.error('Nepodarilo sa vymazať položku faktúry.', e.message),
  });

  const fees: InvoiceItemFragmentFragment[] = useMemo(() => {
    if (!event) return [];
    const items = getEventFees(event);
    return publicOnly ? items.filter((i) => i.public) : items;
  }, [event, publicOnly]);

  if (!event) {
    return null;
  }

  const feeSource = getEventFeeSource(event);

  return (
    <Panel title="Poplatky" gap="medium">
      {feeSource === 'program' && (
        <Text>Tento turnaj preberá poplatky z programu v rámci ktorého je organizovaný.</Text>
      )}
      {feeSource !== 'program' && fees.length === 0 && (
        <Text>Tento turnaj nemá vlastné poplatky.</Text>
      )}
      {fees.length > 0 && (
        <InvoiceItemList
          items={fees}
          onRemove={(i) => deleteInvoiceItem({ variables: { id: i.id } })}
          onClick={(item) => setInvoiceItemEdit(item)}
          // poplatky programu sa upravujú v programe
          editable={canEdit && feeSource === 'event'}
        />
      )}
      <Box direction="row">
        {canEdit && <Button label="Pridať poplatok" onClick={() => setInvoiceItemAdd(true)} />}
      </Box>
      <EditInvoiceItemDialog
        show={!!invoiceItemEdit || invoiceItemAdd}
        item={invoiceItemEdit}
        onClose={() => {
          setInvoiceItemAdd(false);
          setInvoiceItemEdit(undefined);
        }}
        onSubmit={(values) => {
          if (invoiceItemAdd || !values.id) {
            void createInvoiceItem({
              variables: { type: 'event', refId: event.id, item: omit(values, 'id') },
            });
          } else {
            void updateInvoiceItem({
              variables: { id: values.id, item: values },
            });
          }
        }}
      />
    </Panel>
  );
}
