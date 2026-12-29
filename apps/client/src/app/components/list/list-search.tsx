import { Box, TextInput } from 'grommet';
import { ReactNode } from 'react';
import { useIsMobile } from '../../utils/use-is-mobile';

interface ListSearchProps {
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  /** šírka poľa na počítači; na telefóne pole vyplní miesto, ktoré zostane vedľa tlačidiel */
  width?: string;
  /** tlačidlá vedľa poľa */
  children?: ReactNode;
}

/** Vyhľadávacie pole s tlačidlami nad zoznamom. */
export function ListSearch(props: ListSearchProps) {
  const { placeholder, value, onChange, onSubmit, width, children } = props;
  const isMobile = useIsMobile();

  return (
    <Box direction="row" width="100%">
      <form
        onSubmit={onSubmit}
        style={isMobile ? { flex: '1 1 0', minWidth: 0 } : { width, flexShrink: width ? 0 : 1 }}
      >
        <TextInput
          placeholder={placeholder}
          onChange={({ target }) => onChange(target.value)}
          value={value}
          width={isMobile ? undefined : 'auto'}
        />
        <button hidden type="submit" />
      </form>
      {children}
    </Box>
  );
}
