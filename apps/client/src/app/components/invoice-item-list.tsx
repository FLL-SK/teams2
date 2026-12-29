import { Box, Button, Text } from 'grommet';
import { InvoiceItemFragmentFragment } from '../_generated/graphql';
import { JustifiedText } from './justified-text';
import { ListHeader2, ListRow2 } from './list-row';
import { Close, FormView } from 'grommet-icons';
import { useIsMobile } from '../utils/use-is-mobile';

interface InvoiceItemListProps {
  items: InvoiceItemFragmentFragment[];
  onRemove?: (item: InvoiceItemFragmentFragment) => unknown;
  onClick?: (item: InvoiceItemFragmentFragment) => unknown;
  editable?: boolean;
}

export function InvoiceItemList(props: InvoiceItemListProps) {
  const { items, onRemove, onClick, editable } = props;
  const isMobile = useIsMobile();
  // na telefóne je množstvo a jednotková cena pod názvom položky
  const columns = isMobile ? '20px minmax(0, 1fr) 100px 24px' : '20px 1fr 75px 100px 150px auto';

  return (
    <Box>
      <ListHeader2 columns={columns} pad="small">
        <JustifiedText justify="center"></JustifiedText>
        <JustifiedText justify="start">Položka</JustifiedText>
        {!isMobile && (
          <>
            <JustifiedText justify="center">Množstvo</JustifiedText>
            <JustifiedText justify="center">Cena</JustifiedText>
          </>
        )}
        <JustifiedText justify="center">{isMobile ? 'Spolu' : 'Cena celkom'}</JustifiedText>
      </ListHeader2>
      {items.map((item) => (
        <ListRow2
          key={item.id}
          columns={columns}
          pad="small"
          align="center"
          onClick={
            editable
              ? (e) => {
                  e.stopPropagation();
                  onClick?.(item);
                }
              : undefined
          }
        >
          <JustifiedText justify="center">
            {item.public ? <FormView color="green" /> : null}
          </JustifiedText>
          <Box>
            <Text>{item.text}</Text>
            <Text size="small">{item.note}</Text>
            {isMobile && (
              <Text size="small">
                {item.quantity} × {item.unitPrice}
              </Text>
            )}
          </Box>
          {!isMobile && (
            <>
              <JustifiedText justify="center">{item.quantity}</JustifiedText>
              <JustifiedText justify="center">{item.unitPrice}</JustifiedText>
            </>
          )}
          <JustifiedText justify="center">
            {(item.quantity ?? 0) * (item.unitPrice ?? 0)}
          </JustifiedText>
          {editable && onRemove && (
            <Button
              size="large"
              plain
              hoverIndicator
              icon={<Close size="small" />}
              onClick={(e) => {
                e.stopPropagation();
                onRemove(item);
              }}
            />
          )}
        </ListRow2>
      ))}
    </Box>
  );
}
