import { ApolloServerErrorCode } from '@apollo/server/errors';
import { GraphQLError, GraphQLScalarType } from 'graphql';
import { Kind } from 'graphql/language';

const errorMessage = 'Wrong DateTime format.';

function parse(value: unknown): Date | null {
  if (value) {
    if (typeof value === 'object' && Object.keys(value).length === 0) {
      // handling of undefined
      return null;
    }
    const d = new Date(value as string | number);
    if (d.toString() === 'Invalid Date') {
      throw new GraphQLError(errorMessage, {
        extensions: { code: ApolloServerErrorCode.BAD_USER_INPUT },
      });
    }
    return d;
  }
  return null;
}

export const scalarResolver = new GraphQLScalarType({
  name: 'DateTime',
  description: 'Javascript Date object',
  serialize: (value) => (value as Date | null | undefined)?.toISOString() ?? null,
  parseValue: (value) => parse(value),
  parseLiteral: (ast): Date | null => {
    if (ast.kind === Kind.STRING || ast.kind === Kind.INT) {
      return parse(ast.value);
    } else if (ast.kind === Kind.NULL) {
      return null;
    }
    throw new GraphQLError(errorMessage, {
      extensions: { code: ApolloServerErrorCode.BAD_USER_INPUT },
    });
  },
});
