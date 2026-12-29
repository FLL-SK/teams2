import { ApolloServerErrorCode } from '@apollo/server/errors';
import { GraphQLError, GraphQLScalarType } from 'graphql';
import { Kind } from 'graphql/language';
import { ObjectId } from 'mongodb';

const errorMessage = 'Wrong ID format.';

function parse(value: unknown): ObjectId | null {
  if (value) {
    if (typeof value === 'object' && Object.keys(value).length === 0) {
      // handling of undefined
      return null;
    }
    let d: ObjectId;
    try {
      d = new ObjectId(String(value));
    } catch {
      throw new GraphQLError(errorMessage, {
        extensions: { code: ApolloServerErrorCode.BAD_USER_INPUT },
      });
    }

    return d;
  }
  return null;
}

export const scalarResolver = new GraphQLScalarType({
  name: 'ID',
  description: 'BSON ObjectId',
  serialize: (value) => (value as ObjectId | null | undefined)?.toString() ?? null,
  parseValue: (value) => parse(value),
  parseLiteral: (ast): ObjectId | null => {
    if (ast.kind === Kind.STRING) {
      return parse(ast.value);
    } else if (ast.kind === Kind.NULL) {
      return null;
    }
    throw new GraphQLError(errorMessage, {
      extensions: { code: ApolloServerErrorCode.BAD_USER_INPUT },
    });
  },
});
