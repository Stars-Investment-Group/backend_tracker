import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './database/database.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { PortfolioModule } from './portfolio/portfolio.module';
import { InstrumentModule } from './instrument/instrument.module';
import { TransactionModule } from './transaction/transaction.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './sig/guards/roles.guard';
import { RequestIdMiddleware } from './sig/middlewares/request-id.middleware';
import { LoggerMiddleware } from './sig/middlewares/logger.middleware';
import { UemoaModule } from './uemoa/uemoa.module';
import { PortfolioPositionsModule } from './portfolio_positions/portfolio_positions.module';
import { PriceHistoryModule } from './price_history/price_history.module';
import { AlertsModule } from './alerts/alerts.module';
import { WatchlistsModule } from './watchlists/watchlists.module';
import { NewsModule } from './news/news.module';
import { HealthModule } from './health/health.module';
import { CountriesModule } from './countries/countries.module';
import { IndicatorsModule } from './indicators/indicators.module';
import { MacroDataModule } from './macro_data/macro_data.module';
import { MacroRegimeModule } from './macro-regime/macro-regime.module';
import { CountryRatingModule } from './country-rating/country-rating.module';
import { CountryScreenerModule } from './country-screener/country-screener.module';
import { GlobalKpiModule } from './global-kpi/global-kpi.module';
import { RegionsModule } from './regions/regions.module';
import { CalendarModule } from './calendar/calendar.module';
import { DataExplorerModule } from './data-explorer/data-explorer.module';
import { MarketsModule } from './markets/markets.module';
import { PolicyModule } from './policy/policy.module';
import { ReportsModule } from './reports/reports.module';
import { AlertMacroModule } from './alert-macro/alert-macro.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
    }),
    DatabaseModule,
    AuditModule,
    AuthModule,
    UsersModule,
    PortfolioModule,
    InstrumentModule,
    TransactionModule,
    PortfolioPositionsModule,
    PriceHistoryModule,
    UemoaModule,
    NewsModule,
    HealthModule,
    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: 'default',
          ttl: 60000,
          limit: 120,
        },
      ],
    }),
    AlertsModule,
    WatchlistsModule,
    CountriesModule,
    IndicatorsModule,
    MacroDataModule,
    MacroRegimeModule,
    CountryRatingModule,
    CountryScreenerModule,
    GlobalKpiModule,
    RegionsModule,
    CalendarModule,
    DataExplorerModule,
    MarketsModule,
    PolicyModule,
    ReportsModule,
    AlertMacroModule,
    SubscriptionsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // 1. Guard Global d'authentification JWT (@Public pour exclure)
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    // 2. Guard Global de contrôle d'accès RBAC (@Roles)
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    // 3. Guard Global Throttler (Rate Limiting)
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware, LoggerMiddleware).forRoutes('*');
  }
}
