import { Box } from 'grommet';
import { ReactNode } from 'react';
import styled from 'styled-components';
import { appLayout, getColor, margins } from '../../theme';
import { useIsMobile } from '../../utils/use-is-mobile';

const Container = styled(Box)`
  background-color: ${getColor('light-1')};
  border: 1px ${getColor('light-2')} solid;
  border-top-left-radius: ${appLayout.borderRadius.small};
  border-top-right-radius: ${appLayout.borderRadius.small};
  min-height: auto;
  display: block;
  padding: ${margins.small} ${margins.medium};
`;

const Wrapper = styled(Box)<{ justifyContent?: string }>`
  display: grid;
  grid-auto-columns: auto;
  grid-auto-flow: column;
  justify-content: ${(p) => (p.justifyContent ? p.justifyContent : 'start')};
  align-items: center;
  grid-gap: ${margins.medium};
`;

interface ListHeaderRowProps {
  children: ReactNode;
  justifyContent?: string;
}

export function ListHeaderRow(props: ListHeaderRowProps) {
  const { children, justifyContent } = props;
  const isMobile = useIsMobile();
  return (
    <Container>
      <Wrapper
        justifyContent={isMobile ? 'stretch' : justifyContent}
        style={isMobile ? { gridTemplateColumns: 'minmax(0, 1fr)' } : undefined}
      >
        {children}
      </Wrapper>
    </Container>
  );
}
