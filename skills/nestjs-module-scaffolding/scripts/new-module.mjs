#!/usr/bin/env node
// Create a domain feature module with the standard layout.
// Usage: node new-module.mjs <plural-name> [--entity Name] [--root src/modules]
// Example: node new-module.mjs invoices --entity Invoice
// It never overwrites existing files.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith('--'));
const opt = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i === -1 ? fallback : args[i + 1];
};

if (!name || !/^[a-z][a-z0-9-]*$/.test(name)) {
  console.error('Usage: node new-module.mjs <plural-kebab-name> [--entity PascalName] [--root src/modules]');
  process.exit(2);
}

const pascal = (s) => s.split('-').map((p) => p[0].toUpperCase() + p.slice(1)).join('');
const Plural = pascal(name);
const Entity = opt('--entity', Plural.replace(/ies$/, 'y').replace(/s$/, ''));
const entityFile = Entity.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const table = name.replace(/-/g, '_');
const dir = resolve(opt('--root', 'src/modules'), name);

const files = {
  [`${entityFile}.entity.ts`]: `import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('${table}')
export class ${Entity} {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
`,
  [`dto/${entityFile}.dto.ts`]: `import { PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import type { ${Entity} } from '../${entityFile}.entity';

export class Create${Entity}Dto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 200)
  name: string;
}

export class Update${Entity}Dto extends PartialType(Create${Entity}Dto) {}

export class ${Entity}ResponseDto {
  id: string;
  name: string;
  createdAt: string;

  static from(e: ${Entity}): ${Entity}ResponseDto {
    return { id: e.id, name: e.name, createdAt: e.createdAt.toISOString() };
  }
}
`,
  [`${name}.service.ts`]: `import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundError } from '../../common/errors/domain.error';
import { Create${Entity}Dto, ${Entity}ResponseDto, Update${Entity}Dto } from './dto/${entityFile}.dto';
import { ${Entity} } from './${entityFile}.entity';

@Injectable()
export class ${Plural}Service {
  constructor(@InjectRepository(${Entity}) private readonly repo: Repository<${Entity}>) {}

  async get(id: string): Promise<${Entity}ResponseDto> {
    const entity = await this.repo.findOneBy({ id });
    if (!entity) throw new NotFoundError('${Entity}', id);
    return ${Entity}ResponseDto.from(entity);
  }

  async create(dto: Create${Entity}Dto): Promise<${Entity}ResponseDto> {
    const saved = await this.repo.save(this.repo.create(dto));
    return ${Entity}ResponseDto.from(saved);
  }

  async update(id: string, dto: Update${Entity}Dto): Promise<${Entity}ResponseDto> {
    const entity = await this.repo.findOneBy({ id });
    if (!entity) throw new NotFoundError('${Entity}', id);
    const saved = await this.repo.save(this.repo.merge(entity, dto));
    return ${Entity}ResponseDto.from(saved);
  }
}
`,
  [`${name}.controller.ts`]: `import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Create${Entity}Dto, ${Entity}ResponseDto, Update${Entity}Dto } from './dto/${entityFile}.dto';
import { ${Plural}Service } from './${name}.service';

@Controller('${name}')
export class ${Plural}Controller {
  constructor(private readonly service: ${Plural}Service) {}

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string): Promise<${Entity}ResponseDto> {
    return this.service.get(id);
  }

  @Post()
  create(@Body() dto: Create${Entity}Dto): Promise<${Entity}ResponseDto> {
    return this.service.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Update${Entity}Dto): Promise<${Entity}ResponseDto> {
    return this.service.update(id, dto);
  }
}
`,
  [`${name}.module.ts`]: `import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ${Entity} } from './${entityFile}.entity';
import { ${Plural}Controller } from './${name}.controller';
import { ${Plural}Service } from './${name}.service';

@Module({
  imports: [TypeOrmModule.forFeature([${Entity}])],
  controllers: [${Plural}Controller],
  providers: [${Plural}Service],
  exports: [${Plural}Service],
})
export class ${Plural}Module {}
`,
  [`${name}.service.spec.ts`]: `import type { Repository } from 'typeorm';
import { NotFoundError } from '../../common/errors/domain.error';
import type { ${Entity} } from './${entityFile}.entity';
import { ${Plural}Service } from './${name}.service';

describe('${Plural}Service', () => {
  let repo: jest.Mocked<Pick<Repository<${Entity}>, 'findOneBy' | 'save' | 'create' | 'merge'>>;
  let service: ${Plural}Service;

  beforeEach(() => {
    repo = { findOneBy: jest.fn(), save: jest.fn(), create: jest.fn(), merge: jest.fn() } as never;
    service = new ${Plural}Service(repo as unknown as Repository<${Entity}>);
  });

  it('throws NotFoundError when the ${Entity.toLowerCase()} does not exist', async () => {
    repo.findOneBy.mockResolvedValue(null);
    await expect(service.get('00000000-0000-4000-8000-000000000000')).rejects.toBeInstanceOf(NotFoundError);
  });
});
`,
};

let created = 0;
for (const [rel, content] of Object.entries(files)) {
  const path = join(dir, rel);
  if (existsSync(path)) {
    console.log(`skip   ${path} (exists)`);
    continue;
  }
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, content);
  console.log(`create ${path}`);
  created++;
}

console.log(`\n${created} file(s) created. Next steps:
  1. Add ${Plural}Module to AppModule imports.
  2. Add real columns to ${Entity}, then generate a migration (see the typeorm-migrations skill).
  3. Add @Roles(...) or @Public() to routes as needed.`);
