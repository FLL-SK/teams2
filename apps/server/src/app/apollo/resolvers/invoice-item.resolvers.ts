import { QueryResolvers, MutationResolvers, InvoiceItem } from '../../_generated/graphql';
import { ApolloContext } from '../apollo-context';
import { Resolver } from '../type-resolver';
import { orNotFound } from './or-not-found';

export const queryResolvers: QueryResolvers<ApolloContext> = {};

export const typeResolver: Resolver<InvoiceItem> = {};

export const mutationResolvers: MutationResolvers<ApolloContext> = {
  createInvoiceItem: (_parent, { type, refId, item }, { dataSources }) =>
    dataSources.invoice.createInvoiceItem(type, refId, item),
  updateInvoiceItem: (_parent, { id, item }, { dataSources }) =>
    orNotFound(dataSources.invoice.updateInvoiceItem(id, item), 'Fakturačná položka nenájdená'),
  deleteInvoiceItem: (_parent, { id }, { dataSources }) =>
    orNotFound(dataSources.invoice.deleteInvoiceItem(id), 'Fakturačná položka nenájdená'),
};
