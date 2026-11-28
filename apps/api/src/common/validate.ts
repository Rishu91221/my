import { BadRequestException } from '@nestjs/common';
import { ZodTypeAny, z } from 'zod';

/** Parses a request body. On failure, responds 400 with the first readable message. */
export function parse<S extends ZodTypeAny>(schema: S, body: unknown): z.infer<S> {
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue.path.length ? `${issue.path.join('.')}: ` : '';
    throw new BadRequestException(`${field}${issue.message}`);
  }
  return result.data;
}

export const idParam = (value: string): number => {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
  return n;
};
