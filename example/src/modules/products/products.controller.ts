import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { PaginationQueryDto, type Paginated } from '../../common/pagination/pagination.dto';
import { Public, Roles } from '../auth/decorators';
import { Role } from '../users/user.entity';
import { CreateProductDto, ProductResponseDto, UpdateProductDto } from './dto/product.dto';
import { ProductsService } from './products.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  // public: guests can browse the catalog
  @Public()
  @Get()
  list(@Query() query: PaginationQueryDto): Promise<Paginated<ProductResponseDto>> {
    return this.products.list(query);
  }

  // public: guests can open a product page
  @Public()
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string): Promise<ProductResponseDto> {
    return this.products.get(id);
  }

  @Roles(Role.Admin)
  @Post()
  create(@Body() dto: CreateProductDto): Promise<ProductResponseDto> {
    return this.products.create(dto);
  }

  @Roles(Role.Admin)
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductDto): Promise<ProductResponseDto> {
    return this.products.update(id, dto);
  }
}
