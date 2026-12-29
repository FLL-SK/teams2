import { ApolloClient, ApolloLink, InMemoryCache } from '@apollo/client';
import { FragmentDefinitionNode, Kind, OperationDefinitionNode, SelectionSetNode } from 'graphql';
import { merge } from 'lodash';
import { delay, of } from 'rxjs';

type Vars = Record<string, unknown>;
type Data = Record<string, unknown>;
type Responder = (variables: Vars) => Data | Error;

/**
 * Doplní do údajov všetko, čo operácia žiada a test neuviedol: chýbajúce polia ako `null`
 * a `__typename`. Testy tak uvádzajú iba polia, na ktorých záleží.
 */
function complete(
  value: unknown,
  selectionSet: SelectionSetNode,
  fragments: Map<string, FragmentDefinitionNode>,
  typeName: string,
): unknown {
  if (value == null) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((v) => complete(v, selectionSet, fragments, typeName));
  }

  const source = value as Data;
  const fragmentOf = (name: string) => {
    const fragment = fragments.get(name);
    if (!fragment) {
      throw new Error(`Neznámy fragment ${name}`);
    }
    return fragment;
  };
  const spread = selectionSet.selections.find((s) => s.kind === Kind.FRAGMENT_SPREAD);
  const type = spread ? fragmentOf(spread.name.value).typeCondition.name.value : typeName;

  const out: Data = {};
  for (const s of selectionSet.selections) {
    if (s.kind === Kind.FRAGMENT_SPREAD) {
      merge(out, complete(source, fragmentOf(s.name.value).selectionSet, fragments, type));
    } else if (s.kind === Kind.FIELD) {
      const name = s.name.value;
      if (name === '__typename') {
        out[name] = type;
      } else if (s.selectionSet) {
        const nested = complete(source[name], s.selectionSet, fragments, `Mock_${name}`);
        merge(out, { [name]: nested });
      } else {
        out[name] = source[name] ?? null;
      }
    }
  }
  return out;
}

/**
 * Apollo klient, ktorý odpovedá podľa názvu operácie, a záznam zavolaných operácií.
 * Odpoveď `Error` sa vráti ako GraphQL chyba; nemockovaná operácia skončí chybou.
 */
export function createMockApi(responders: Record<string, Responder>) {
  const calls: { name: string; variables: Vars }[] = [];

  const link = new ApolloLink((operation) => {
    const name = operation.operationName ?? '';
    calls.push({ name, variables: operation.variables });

    const data =
      responders[name]?.(operation.variables) ?? new Error(`Nemockovaná operácia ${name}`);
    if (data instanceof Error) {
      return of({ data: null, errors: [{ message: data.message }] }).pipe(delay(0));
    }

    const definitions = operation.query.definitions;
    const fragments = new Map(
      definitions
        .filter((d): d is FragmentDefinitionNode => d.kind === Kind.FRAGMENT_DEFINITION)
        .map((d) => [d.name.value, d]),
    );
    const root = definitions.find(
      (d): d is OperationDefinitionNode => d.kind === Kind.OPERATION_DEFINITION,
    );
    if (!root) {
      throw new Error(`Dokument ${name} neobsahuje operáciu`);
    }
    return of({
      data: complete(data, root.selectionSet, fragments, 'Root') as Data,
    }).pipe(delay(0));
  });

  return {
    client: new ApolloClient({ cache: new InMemoryCache(), link }),
    /** Premenné všetkých volaní danej operácie. */
    callsOf: (name: string) => calls.filter((c) => c.name === name).map((c) => c.variables),
  };
}

export type MockApi = ReturnType<typeof createMockApi>;
