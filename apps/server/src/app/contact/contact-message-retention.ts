import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CONTACT_RETENTION_MONTHS } from '@wayfinder/domain';
import { Repository } from 'typeorm';
import { Clock } from '../common/clock';
import { ContactMessageEntity } from './models';

export const SWEEP_INTERVAL_MS = 60 * 60 * 1000;

// Each sweep works from the stored arrival times, so a restart or a missed sweep loses nothing.
@Injectable()
export class ContactMessageRetention
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ContactMessageRetention.name);
  private sweepTimer?: NodeJS.Timeout;
  private latestSweep: Promise<void> = Promise.resolve();

  constructor(
    @InjectRepository(ContactMessageEntity)
    private readonly messages: Repository<ContactMessageEntity>,
    private readonly clock: Clock,
  ) {}

  onApplicationBootstrap(): void {
    this.startSweep();
    this.sweepTimer = setInterval(() => this.startSweep(), SWEEP_INTERVAL_MS);
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.sweepTimer);
    await this.latestSweep;
  }

  async sweep(): Promise<void> {
    try {
      const deletedCount = await this.deleteExpired();
      if (deletedCount > 0) {
        this.logger.log(`Deleted ${deletedCount} expired contact messages`);
      }
    } catch (error) {
      this.logger.error(
        `Could not delete expired contact messages, will try again: ${String(error)}`,
      );
    }
  }

  private startSweep(): void {
    this.latestSweep = this.sweep();
  }

  private async deleteExpired(): Promise<number> {
    const { affected } = await this.messages
      .createQueryBuilder()
      .delete()
      .where(
        'created_at <= CAST(:now AS timestamptz) - make_interval(months => :retentionMonths)',
        {
          now: this.clock.now(),
          retentionMonths: CONTACT_RETENTION_MONTHS,
        },
      )
      .execute();
    return affected ?? 0;
  }
}
