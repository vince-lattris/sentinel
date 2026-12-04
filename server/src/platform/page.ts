import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { AppError } from './app-error.js';
import { platformErrors } from './errors.js';

export const pageSizeCap = 500;

export interface Page<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface PageRequest {
  readonly page: number | undefined;
  readonly pageSize: number | undefined;
}

export function PageNumber(): PropertyDecorator {
  return applyDecorators(
    IsOptional(),
    Type(() => Number),
    IsInt(),
    Min(1),
    Max(Number.MAX_SAFE_INTEGER),
  );
}

export function PageSizeNumber(): PropertyDecorator {
  return applyDecorators(
    IsOptional(),
    Type(() => Number),
    IsInt(),
    Min(1),
    Max(pageSizeCap),
  );
}

export class PageQuery {
  @PageNumber()
  readonly page?: number;

  @PageSizeNumber()
  readonly pageSize?: number;

  toPageRequest(): PageRequest {
    return { page: this.page, pageSize: this.pageSize };
  }
}

export class PageResponse<T> {
  readonly items: T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;

  constructor({ items, total, page, pageSize }: Page<T>) {
    this.items = [...items];
    this.total = total;
    this.page = page;
    this.pageSize = pageSize;
  }
}

export interface PageLimits {
  readonly defaultPageSize: number;
  readonly maxPageSize: number;
}

export function resolvePage({ request, limits }: { request: PageRequest; limits: PageLimits }): {
  page: number;
  pageSize: number;
} {
  const pageSize = request.pageSize ?? limits.defaultPageSize;
  if (pageSize > limits.maxPageSize) {
    throw new AppError(platformErrors.requestInvalid, {
      fields: [
        {
          field: 'pageSize',
          problems: [`pageSize must not be greater than ${limits.maxPageSize}`],
        },
      ],
    });
  }
  return { page: request.page ?? 1, pageSize };
}
