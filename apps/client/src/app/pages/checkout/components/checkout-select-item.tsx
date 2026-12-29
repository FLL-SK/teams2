import { Box, Button, Spinner, Text } from 'grommet';
import {
  ProductFragment,
  TeamFragmentFragment,
  GetProductsDocument,
  GetProductsQuery,
  GetProductsQueryVariables,
} from '../../../_generated/graphql';
import { useQuery } from '@apollo/client/react';
import { CheckoutDetails } from './types';
import { ProductTile } from './product-tile';
import { ButtonRow } from '../../../components/button-row';

interface CheckoutSelectProductProps {
  team: TeamFragmentFragment;
  details: CheckoutDetails;
  onSubmit: (product: ProductFragment) => void;
  nextStep: () => void;
  prevStep: () => void;
  cancel: () => void;
}

export function CheckoutSelectProduct(props: CheckoutSelectProductProps) {
  const { details, onSubmit, nextStep, prevStep, cancel, team } = props;
  const { data, loading } = useQuery<GetProductsQuery, GetProductsQueryVariables>(
    GetProductsDocument,
    { variables: { teamId: team.id } },
  );

  if (loading) {
    return <Spinner />;
  }

  const products = data?.getProducts ?? [];

  return (
    <Box gap="medium">
      <Text>Vyberte si registráciu:</Text>

      {products.map((product) => (
        <ProductTile key={product.id} product={product} onSelect={onSubmit} />
      ))}

      <ButtonRow justify="between">
        <Button label="Späť" onClick={prevStep} />
        <Button plain label="Zrušiť" hoverIndicator onClick={cancel} />
        <Button primary label="Pokračovať" onClick={nextStep} disabled={!details.program?.id} />
      </ButtonRow>
    </Box>
  );
}
