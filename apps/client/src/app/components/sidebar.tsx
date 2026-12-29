import { Box, Button, Layer, Text } from 'grommet';
import { Close } from 'grommet-icons';
import { GapType, WidthType } from 'grommet/utils';
import { ReactNode } from 'react';
import { useIsMobile } from '../utils/use-is-mobile';

interface SidebarProps {
  onClose?: () => unknown;
  children?: ReactNode | null;
  width?: WidthType;
  title?: string;
  gap?: GapType;
}

interface ClosableSidebarProps extends SidebarProps {
  show: boolean;
}

export function Sidebar(props: SidebarProps) {
  const { onClose, children, width = '300px', title = '', gap } = props;
  const isMobile = useIsMobile();

  return (
    <Box
      height={isMobile ? '100dvh' : '100vh'}
      width={isMobile ? '100vw' : width}
      background="brandLighter"
      pad="small"
    >
      <Box direction="row" align="center" justify="between" flex={isMobile ? false : undefined}>
        {(title || onClose) && (
          <Text weight="bold" size="large">
            {title ?? ''}
          </Text>
        )}
        {onClose && (
          <Button icon={<Close size="small" />} onClick={() => onClose()} a11yTitle="Zavrieť" />
        )}
      </Box>
      <Box
        height={isMobile ? undefined : '100%'}
        flex={isMobile}
        width="100%"
        overflow={isMobile ? { vertical: 'auto' } : undefined}
        gap={gap}
      >
        {children}
      </Box>
    </Box>
  );
}

export function ClosableSidebar(props: ClosableSidebarProps) {
  const { show, onClose, children, width = '300px', title, gap } = props;

  if (!show) {
    return null;
  }
  return (
    <Layer
      onEsc={() => onClose && onClose()}
      onClickOutside={() => onClose && onClose()}
      modal={false}
      position="right"
      // šírku na telefóne nastavuje Sidebar – Grommet by pri otočení telefónu obsah vytvoril nanovo
      responsive={false}
    >
      <Sidebar onClose={onClose} width={width} title={title} gap={gap}>
        {children}
      </Sidebar>
    </Layer>
  );
}
