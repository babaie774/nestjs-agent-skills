import { PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import type { Product } from '../product.entity';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

export class CreateProductDto {
  @Transform(trim)
  @Matches(/^[A-Z0-9-]{3,64}$/, { message: 'sku must be 3-64 chars: A-Z, 0-9 or -' })
  sku: string;

  @Transform(trim)
  @IsString()
  @Length(1, 200)
  name: string;

  @IsInt()
  @Min(0)
  @Max(100_000_000)
  priceCents: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateProductDto extends PartialType(CreateProductDto) {}

/** What the API returns. Keeps internal columns (version) out of responses. */
export class ProductResponseDto {
  id: string;
  sku: string;
  name: string;
  priceCents: number;
  stock: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;

  static from(p: Product): ProductResponseDto {
    return {
      id: p.id,
      sku: p.sku,
      name: p.name,
      priceCents: p.priceCents,
      stock: p.stock,
      isActive: p.isActive,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  }
}
