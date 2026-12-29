import React from 'react';
import {
  Box,
  BoxExtendedProps,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Layer,
  Text,
} from 'grommet';
import { Close } from 'grommet-icons';
import { useIsMobile } from '../utils/use-is-mobile';

interface ModalProps extends BoxExtendedProps {
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  showButton?: boolean;
  buttonLabel?: string;
  show?: boolean;
}

export function Modal(props: ModalProps) {
  const {
    onClose,
    children,
    title,
    footer,
    show = true,
    showButton = false,
    buttonLabel = 'Ok',
    width,
    height,
    overflow,
  } = props;
  const isMobile = useIsMobile();

  if (!show) {
    return null;
  }

  return (
    <Layer onEsc={onClose}>
      <Card
        width={isMobile ? '100%' : width}
        height={isMobile ? '100%' : height}
        overflow={isMobile ? 'hidden' : (overflow ?? 'scroll')}
        round={isMobile ? 'none' : undefined}
      >
        <CardHeader background={'light-3'} pad="small" flex={isMobile ? false : undefined}>
          <Box width="100%" justify="between" direction="row">
            <Text size="medium" weight="bold">
              {title}
            </Text>
            <Button plain icon={<Close />} onClick={onClose} a11yTitle="Zavrieť" />
          </Box>
        </CardHeader>
        {/* na telefóne je dialóg na celú obrazovku a posúva sa iba obsah medzi hlavičkou a pätičkou;
            obal ostáva v oboch rozloženiach, aby sa pri otočení telefónu nestratil rozpísaný formulár */}
        <CardBody pad="small" overflow={isMobile ? 'auto' : undefined}>
          <div style={isMobile ? { flex: 'none' } : { display: 'contents' }}>{children}</div>
        </CardBody>
        {(footer || showButton) && (
          <CardFooter pad="small" flex={isMobile ? false : undefined}>
            {footer}
            {showButton && <Button label={buttonLabel} onClick={onClose} />}
          </CardFooter>
        )}
      </Card>
    </Layer>
  );
}
