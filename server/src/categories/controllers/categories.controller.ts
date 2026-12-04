import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { Reads, Writes } from '../../platform/route-access.js';
import { CategoryParams, CategoryResponse, SaveCategoryBody } from '../models/http.js';
import { CategoriesService } from '../service.js';

@Controller('categories')
export class CategoriesController {
  readonly #categories: CategoriesService;

  constructor(categories: CategoriesService) {
    this.#categories = categories;
  }

  @Get()
  @Reads()
  async list(): Promise<CategoryResponse[]> {
    const categories = await this.#categories.list();
    return categories.map((category) => new CategoryResponse(category));
  }

  @Post()
  @Writes()
  async create(@Body() body: SaveCategoryBody): Promise<CategoryResponse> {
    return new CategoryResponse(await this.#categories.create(body));
  }

  @Put(':id')
  @Writes()
  async update(
    @Param() params: CategoryParams,
    @Body() body: SaveCategoryBody,
  ): Promise<CategoryResponse> {
    return new CategoryResponse(await this.#categories.update({ id: params.id, input: body }));
  }

  @Delete(':id')
  @Writes()
  @HttpCode(204)
  remove(@Param() params: CategoryParams): Promise<void> {
    return this.#categories.remove(params.id);
  }
}
