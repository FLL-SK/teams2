import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from 'grommet';
import { useAppUser } from '../../components/app-user/use-app-user';
import { ErrorPage } from '../../components/error-page';
import {
  TeamFilterInput,
  TeamListFragmentFragment,
  GetTeamsQuery,
  GetTeamsQueryVariables,
  GetTeamsDocument,
} from '../../_generated/graphql';
import { TeamList } from './components/team-list';
import { Close, Filter } from 'grommet-icons';
import TeamSidebar from './components/team-sidebar';
import { BasePage } from '../../components/base-page';
import TeamListFilter, { TeamListFilterValues } from './components/team-list-filter';
import { useSearchParams } from 'react-router';
import {
  constructTeamListSearchParams,
  parseTeamListSearchParams,
} from './components/team-list-params';
import { useLazyQuery } from '@apollo/client/react';
import { ListSearch } from '../../components/list/list-search';

export function TeamListPage() {
  const { user, isAdmin } = useAppUser();
  const [selectedTeam, setSelectedTeam] = useState<string>();
  const [showFilter, setShowFilter] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [filter, setFilter] = useState<TeamListFilterValues>({});

  const [fetchTeams, { data: teamsData, error: teamsDataError, loading: teamsLoading }] =
    useLazyQuery<GetTeamsQuery, GetTeamsQueryVariables>(GetTeamsDocument);

  const [searchText, setSearchText] = useState('');
  const [searchTextEditing, setSearchTextEditing] = useState('');
  const [searchResults, setSearchResults] = useState<TeamListFragmentFragment[]>([]);

  useEffect(() => {
    const flt = parseTeamListSearchParams(searchParams);

    const f: TeamFilterInput = {};
    if (flt.tags) {
      f.hasTags = flt.tags;
    }
    if (flt.includeInactive) {
      f.includeInactive = flt.includeInactive;
    }

    setSearchText(flt.query ?? '');
    setSearchTextEditing(flt.query ?? '');

    void fetchTeams({ variables: { filter: f } });
    setFilter(flt);
  }, [fetchTeams, searchParams]);

  const handleApplyFilter = useCallback(
    (filter: TeamListFilterValues) => {
      const sp = constructTeamListSearchParams(filter);
      setSearchParams(new URLSearchParams(sp));
    },
    [setSearchParams],
  );

  const searchList = useMemo(
    () =>
      (teamsData?.getTeams ?? []).map((t) => ({
        text: `${t.name.toLocaleLowerCase()} ${t.address.city.toLocaleLowerCase()}`,
        value: t,
      })),
    [teamsData?.getTeams],
  );

  useEffect(() => {
    if (searchText.length === 0) {
      setSearchResults(searchList.map((l) => l.value));
    } else {
      const results = searchList
        .filter((item) => item.text.includes(searchText.toLocaleLowerCase()))
        .map((item) => item.value);
      setSearchResults(results);
    }
  }, [searchText, searchList]);

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    handleApplyFilter({ ...filter, query: searchTextEditing });
  };

  if (teamsDataError) {
    return <ErrorPage title="Chyba pri získavaní zoznamu tímov." />;
  }

  const rowGetter = (index: number) => (index < searchResults.length ? searchResults[index] : null);

  if (user && !isAdmin()) {
    return <ErrorPage title="Nemáte oprávnenie na zobrazenie tímov." />;
  }

  return (
    <BasePage title="Tímy" loading={teamsLoading}>
      <TeamList
        rowCount={searchResults.length}
        rowGetter={rowGetter}
        actionPanel={
          <ListSearch
            placeholder="Hľadať názov tímu/mesto"
            value={searchTextEditing}
            onChange={setSearchTextEditing}
            onSubmit={handleSearchSubmit}
          >
            <Button
              icon={<Close />}
              a11yTitle="Zrušiť hľadanie"
              onClick={() => handleApplyFilter({ ...filter, query: null })}
            />
            <Button
              plain
              icon={Object.keys(filter).length === 0 ? <Filter /> : <Filter color="red" />}
              tip="Filter"
              a11yTitle="Filter"
              onClick={() => {
                setShowFilter(true);
                setSelectedTeam(undefined);
              }}
            />
          </ListSearch>
        }
        onSelect={(t) => {
          setSelectedTeam(t.id);
          setShowFilter(false);
        }}
      />
      {selectedTeam && (
        <TeamSidebar
          team={searchList.find((item) => item.value.id === selectedTeam)?.value}
          onClose={() => setSelectedTeam(undefined)}
        />
      )}
      <TeamListFilter
        show={showFilter}
        onClose={() => setShowFilter(false)}
        values={filter}
        onChange={handleApplyFilter}
      />
    </BasePage>
  );
}
