import React from 'react';
import { Box, Button, Text, Spinner, Grid } from 'grommet';
import { Menu as MenuIcon } from 'grommet-icons';
import { MainMenu, MobileMenu } from './main-menu';
import { useIsMobile } from '../utils/use-is-mobile';
import styled from 'styled-components';
import { ForceGdprDialog } from './dialogs/force-gdpr';
import {
  GetRegistrationsCountDocument,
  GetRegistrationsCountQuery,
  GetRegistrationsCountQueryVariables,
} from '../_generated/graphql';
import { useQuery } from '@apollo/client/react';

interface BasePageProps {
  title?: string;
  children: React.ReactNode;
  loading?: boolean;
}

const PageWrapper = styled(Box)`
  max-height: 100%;
  width: 100%;
  overflow: auto;
`;

const PageContent = styled(Box)`
  height: 100%;
  width: 100%;
  /*overflow: auto;*/
`;

const PageTitle = ({ title }: { title?: string }) => (
  <Box margin={{ bottom: 'medium' }}>
    <Text size="xlarge" weight="bold">
      {title}
    </Text>
  </Box>
);

export function BasePage(props: BasePageProps) {
  const { children, title, loading } = props;
  const isMobile = useIsMobile();
  const [showMenu, setShowMenu] = React.useState(false);

  const { data: unconfirmedRegs } = useQuery<
    GetRegistrationsCountQuery,
    GetRegistrationsCountQueryVariables
  >(GetRegistrationsCountDocument, {
    variables: { filter: { onlyUnconfirmed: true } },
    pollInterval: 300000,
  });
  const { data: uninvoicedRegs } = useQuery<
    GetRegistrationsCountQuery,
    GetRegistrationsCountQueryVariables
  >(GetRegistrationsCountDocument, {
    variables: { filter: { onlyNotInvoiced: true } },
    pollInterval: 300000,
  });
  const { data: unpaidRegs } = useQuery<
    GetRegistrationsCountQuery,
    GetRegistrationsCountQueryVariables
  >(GetRegistrationsCountDocument, {
    variables: { filter: { onlyUnpaid: true } },
    pollInterval: 300000,
  });
  const { data: unshippedRegs } = useQuery<
    GetRegistrationsCountQuery,
    GetRegistrationsCountQueryVariables
  >(GetRegistrationsCountDocument, {
    variables: { filter: { onlyNotShipped: true } },
    pollInterval: 300000,
  });

  const regCount = {
    unconfirmed: unconfirmedRegs?.getRegistrationsCount ?? 0,
    uninvoiced: uninvoicedRegs?.getRegistrationsCount ?? 0,
    unpaid: unpaidRegs?.getRegistrationsCount ?? 0,
    unshipped: unshippedRegs?.getRegistrationsCount ?? 0,
  };

  // Jedna štruktúra pre obe rozloženia – pri otočení telefónu sa zmení iba vzhľad a obsah stránky
  // (napr. rozpísaný formulár) sa nevytvorí nanovo.
  return (
    <Grid
      columns={isMobile ? [['0', '1fr']] : ['150px', 'auto']}
      rows={isMobile ? ['auto', '1fr'] : undefined}
      style={isMobile ? { minHeight: '100dvh' } : undefined}
    >
      {isMobile ? (
        <Box
          as="header"
          direction="row"
          align="center"
          background="brandLighter"
          style={{ position: 'sticky', top: 0, zIndex: 10 }}
        >
          <Button icon={<MenuIcon />} onClick={() => setShowMenu(true)} a11yTitle="Otvoriť menu" />
          <Text size="large" weight="bold" style={{ overflowWrap: 'anywhere' }}>
            {title}
          </Text>
        </Box>
      ) : (
        <MainMenu regCount={regCount} />
      )}
      <PageWrapper pad={isMobile ? 'small' : 'medium'}>
        {!isMobile && <PageTitle title={title} />}
        {loading ? <Spinner /> : <PageContent>{children}</PageContent>}
      </PageWrapper>
      {isMobile && showMenu && (
        <MobileMenu regCount={regCount} onClose={() => setShowMenu(false)} />
      )}
      <ForceGdprDialog />
    </Grid>
  );
}
