import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundError } from '../../common/errors/domain.error';
import { User } from './user.entity';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  async findById(id: string): Promise<User> {
    const user = await this.users.findOneBy({ id });
    if (!user) throw new NotFoundError('User', id);
    return user;
  }

  /** Creates the user on first login. Safe under concurrent calls. */
  async findOrCreateByEmail(email: string): Promise<User> {
    const normalized = email.trim().toLowerCase();
    await this.users
      .createQueryBuilder()
      .insert()
      .into(User)
      .values({ email: normalized })
      .orIgnore()
      .execute();
    return this.users.findOneByOrFail({ email: normalized });
  }
}
