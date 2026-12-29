import { Box, Text, Tip } from 'grommet';
import { ReactNode } from 'react';
import { useIsMobile } from '../utils/use-is-mobile';
import { LabelValueGroupContext } from './label-value-group';

interface LabelValueProps {
  label: string;
  labelWidth?: string;
  value?: string | null;
  tip?: string;
  direction?: 'row' | 'column';
  children?: ReactNode;
}

export const LabelValue = (props: LabelValueProps) => {
  const { label, value = '', direction, labelWidth, children } = props;
  const isMobile = useIsMobile();
  return (
    <LabelValueGroupContext.Consumer>
      {(context) => {
        // na telefóne je popisok vždy nad hodnotou – vedľa popisku s pevnou šírkou nezostane miesto
        const dir = isMobile ? 'column' : (direction ?? context.direction ?? 'column');
        const width = isMobile
          ? '100%'
          : (labelWidth ?? context.labelWidth ?? (dir === 'row' ? '50%' : '100%'));

        return (
          <Box
            direction={dir}
            border={{ side: 'bottom', color: 'light-3' }}
            gap="xsmall"
            align={dir === 'row' ? 'center' : undefined}
            // justify={dir == 'row' ? 'between' : undefined}
          >
            <Box width={{ width, min: width }}>
              {props.tip && (
                <Tip content={props.tip}>
                  <Text weight="bold">{label}</Text>
                </Tip>
              )}
              {!props.tip && <Text weight="bold">{label}</Text>}
            </Box>
            {typeof value === 'string' && (
              <Text style={isMobile ? { overflowWrap: 'anywhere' } : undefined}>{value}</Text>
            )}
            {children}
          </Box>
        );
      }}
    </LabelValueGroupContext.Consumer>
  );
};
