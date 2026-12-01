import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { SubscriptionsService } from './subscriptions.service';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/sig/decorators/current-user.decorator';

@ApiTags('subscriptions')
@ApiBearerAuth('access-token')
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}


  @Get('me')
  @ApiOperation({
    summary: 'Consulter mon abonnement actuel',
  })
  async getMySubscription(
    @CurrentUser('id') userId: string,
  ) {
    return this.subscriptionsService.getMySubscription(userId);
  }

  @Get('me/history')
  @ApiOperation({
    summary: 'Consulter mon historique des abonnements',
  })
  async getMySubscriptionHistory(
    @CurrentUser('id') userId: string,
  ) {
    return this.subscriptionsService.getMySubscriptionHistory(userId);
  }

  
}
