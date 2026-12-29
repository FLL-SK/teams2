import React from 'react';
import { appPath } from '@teams2/common';
import { Nav, Sidebar, Button, Box, Layer, Text } from 'grommet';
import { Close } from 'grommet-icons';
import { Location, useLocation, useNavigate } from 'react-router';
import { Logo } from './logo';
import { useAppUser } from './app-user/use-app-user';
import { getColor } from '../theme';
import styled from 'styled-components';
import { useApolloClient } from '@apollo/client/react';
import { useAuthenticate } from '@teams2/auth-react';

interface MenuButtonProps {
  icon?: React.JSX.Element;
  path?: string;
  title: string;
  from?: Location;
  onClick?: () => void;
  badges?: Badge[];
}

const StyledButton = styled(Button)`
  font-weight: bold;
  color: ${getColor('brand')};
  width: 100%;
`;

interface Badge {
  label: string;
  color: string;
  tip?: string;
}

/** Mobilné menu – po výbere položky sa zavrie; popis odznakov je text (na dotyku nie je `tip`). */
const MobileMenuContext = React.createContext<{ onSelect: () => void } | undefined>(undefined);

const MultiBadge = (props: { badges?: Badge[] }) => {
  const isMobileMenu = !!React.useContext(MobileMenuContext);
  if (!props.badges || props.badges.length === 0) {
    return null;
  }

  return (
    <Box direction="row" align="center" gap="xxsmall" wrap={isMobileMenu}>
      {props.badges.map((badge, idx) => (
        <Box key={idx} pad="xxsmall" background={badge.color} round="small" align="center">
          <Text size="small" color="white" tip={{ content: badge.tip }}>
            {isMobileMenu && badge.tip ? `${badge.label} ${badge.tip}` : badge.label}
          </Text>
        </Box>
      ))}
    </Box>
  );
};

const MenuButton = ({ path, title, icon, onClick, badges }: MenuButtonProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const mobileMenu = React.useContext(MobileMenuContext);

  const handleClick = () => {
    mobileMenu?.onSelect();
    if (onClick) {
      onClick();
    } else if (path) {
      void navigate(path, { state: { from: location } });
    }
  };

  return (
    <StyledButton plain onClick={handleClick}>
      <Box pad={mobileMenu ? { vertical: 'small' } : undefined}>
        {icon}
        {title}
        <MultiBadge badges={badges} />
      </Box>
    </StyledButton>
  );
};

interface MenuProps {
  regCount?: { unconfirmed: number; unpaid: number; uninvoiced: number; unshipped: number };
}

function regsToBadges(regCount?: MenuProps['regCount']) {
  if (!regCount) {
    return [];
  }
  const { unconfirmed, unpaid, uninvoiced, unshipped } = regCount;
  const badges: Badge[] = [];
  if (unconfirmed > 0) {
    badges.push({
      label: unconfirmed < 10 ? `${unconfirmed}` : '9+',
      color: 'status-critical',
      tip: 'nepotvrdené',
    });
  }
  if (uninvoiced > 0) {
    badges.push({
      label: uninvoiced < 10 ? `${uninvoiced}` : '9+',
      color: 'magenta',
      tip: 'nefakturované',
    });
  }

  if (unpaid > 0) {
    badges.push({
      label: unpaid < 10 ? `${unpaid}` : '9+',
      color: 'status-warning',
      tip: 'nezaplatené',
    });
  }
  if (unshipped > 0) {
    badges.push({
      label: unshipped < 10 ? `${unshipped}` : '9+',
      color: 'status-ok',
      tip: 'neodoslané',
    });
  }
  return badges;
}

function Menu(props: MenuProps) {
  const { isAuthenticated } = useAuthenticate();
  const { user: appUser, isAdmin } = useAppUser();

  return (
    <Nav align="center" justify="between" gap="medium">
      {!isAuthenticated && <MenuButton path={appPath.login()} title={'Prihlásiť sa'} />}
      {appUser?.isAdmin && (
        <MenuButton
          path={appPath.registrations()}
          title="Registrácie"
          badges={regsToBadges(props.regCount)}
        />
      )}
      {isAuthenticated && <MenuButton path={appPath.events()} title="Turnaje" />}
      {(isAdmin() || (appUser?.managingPrograms ?? []).length > 0) && (
        <MenuButton path={appPath.programs()} title="Programy" />
      )}
      {isAdmin() && <MenuButton path={appPath.teams()} title="Tímy" />}
      {isAdmin() && <MenuButton path={appPath.users()} title="Používatelia" />}
      {isAdmin() && <MenuButton path={appPath.settings()} title="Nastavenia" />}
    </Nav>
  );
}

const Footer = () => {
  const navigate = useNavigate();
  const { isAuthenticated, user, logout } = useAuthenticate();
  const apolloClient = useApolloClient();

  return (
    <Nav gap="medium" align="center">
      {isAuthenticated && <MenuButton path={appPath.profile(user?.id)} title={'Môj profil'} />}
      {isAuthenticated && (
        <MenuButton
          title={'Odhlásiť sa'}
          onClick={() => {
            void navigate('/');
            logout();
            void apolloClient.clearStore();
          }}
        />
      )}
    </Nav>
  );
};

interface MainMenuProps {
  regCount?: { unconfirmed: number; unpaid: number; uninvoiced: number; unshipped: number };
}

export function MainMenu(props: MainMenuProps) {
  const { regCount } = props;

  return (
    <Sidebar
      background="brandLighter"
      pad="medium"
      height="100vh"
      header={<Logo width="100%" height="100px" />}
      footer={<Footer />}
      overflow="hidden"
    >
      <Menu regCount={regCount} />
    </Sidebar>
  );
}

interface MobileMenuProps extends MainMenuProps {
  onClose: () => void;
}

/** Výsuvné menu na telefóne. */
export function MobileMenu(props: MobileMenuProps) {
  const { regCount, onClose } = props;

  return (
    <Layer
      position="left"
      full="vertical"
      responsive={false}
      onEsc={onClose}
      onClickOutside={onClose}
    >
      <MobileMenuContext.Provider value={{ onSelect: onClose }}>
        <Box
          background="brandLighter"
          width={{ width: '280px', max: '85vw' }}
          height="100%"
          pad="small"
          overflow={{ vertical: 'auto' }}
        >
          <Box direction="row" justify="end" flex={false}>
            <Button icon={<Close />} onClick={onClose} a11yTitle="Zavrieť menu" />
          </Box>
          <Box pad={{ horizontal: 'small' }} gap="large" flex={false}>
            <Menu regCount={regCount} />
            <Footer />
          </Box>
        </Box>
      </MobileMenuContext.Provider>
    </Layer>
  );
}
