import { Injectable } from '@nestjs/common';
import { DatabaseService } from 'src/database/database.service';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';

@Injectable()
export class SubscriptionsService {

  constructor(private readonly databaseService: DatabaseService) {}


  /**
   * Retourne l'abonnement actuellement actif de l'utilisateur.
   * Si aucun abonnement payant n'est actif, l'utilisateur est considéré FREE.
   */
  async getMySubscription(userId: string) {
    const now = new Date();

    const subscription = await this.databaseService.subscription.findFirst({
      where: {
        userId,
        status: 'ACTIVE',
        AND: [
          {
            OR: [
              { startDate: null },
              { startDate: { lte: now } },
            ],
          },
          {
            OR: [
              { endDate: null },
              { endDate: { gte: now } },
            ],
          },
        ],
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!subscription) {
      return {
        hasActiveSubscription: false,
        plan: 'FREE',
        status: 'FREE',
        subscription: null,
      };
    }

    return {
      hasActiveSubscription: true,
      plan: subscription.plan,
      status: subscription.status,
      subscription,
    };
  }

  /**
   * Retourne tout l'historique des abonnements de l'utilisateur.
   */
  async getMySubscriptionHistory(userId: string) {
    const subscriptions = await this.databaseService.subscription.findMany({
      where: {
        userId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return {
      total: subscriptions.length,
      subscriptions,
    };
  }
}
