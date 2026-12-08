
import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DatabaseService } from '../database/database.service';
import { FindIndicatorsDto } from './dto/find-indicators.dto';

const DBNOMICS_BASE_URL = 'https://api.db.nomics.world/v22';

export interface TransformedIndicator {
  provider: string;
  dataset: string;
  seriesCode: string;
  seriesName: string;
  country: string | null;
  period: string;
  value: number;
}

interface SeriesConfig {
  provider: string;
  dataset: string;
  seriesCode: string;
  country: string | null;
}

const SERIES_TO_SYNC: SeriesConfig[] = [
  {
    provider: 'BCEAO',
    dataset: 'TC_A',
    seriesCode: 'ZZZSF3100A0GP',
    country: null,
  },
  {
    provider: 'BCEAO',
    dataset: 'PIBN',
    seriesCode: 'KKKSR1015A0BP',
    country: 'SN',
  },
];

@Injectable()
export class UemoaService {
  private readonly logger = new Logger(UemoaService.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly db: DatabaseService,
  ) {}

  // ---------- EXTRACT ----------

  async fetchSeries(
    provider: string,
    dataset: string,
    seriesCode: string,
  ) {
    const url =
      `${DBNOMICS_BASE_URL}/series/${provider}/${dataset}/${seriesCode}?observations=1`;

    this.logger.log(`Appel DBnomics : ${url}`);

    const response = await firstValueFrom(
      this.httpService.get(url),
    );

    return response.data;
  }

  // ---------- TRANSFORM ----------

  transformSeries(
    rawResponse: any,
    country: string | null = null,
  ): TransformedIndicator[] {
    const doc = rawResponse?.series?.docs?.[0];

    if (!doc) {
      this.logger.warn(
        'Aucune série trouvée dans la réponse DBnomics',
      );
      return [];
    }

    const {
      provider_code,
      dataset_code,
      series_code,
      series_name,
      period,
      value,
    } = doc;

    if (
      !Array.isArray(period) ||
      !Array.isArray(value)
    ) {
      this.logger.warn(
        `Données invalides pour la série ${series_code}`,
      );
      return [];
    }

    const rows: TransformedIndicator[] = [];

    for (let index = 0; index < period.length; index++) {
      const currentPeriod = period[index];
      const currentValue = value[index];

      // Les valeurs nulles ou non numériques ne peuvent
      // pas être enregistrées dans un champ Prisma Float.
      if (
        typeof currentPeriod !== 'string' ||
        currentValue === null ||
        currentValue === undefined ||
        !Number.isFinite(Number(currentValue))
      ) {
        continue;
      }

      rows.push({
        provider: provider_code,
        dataset: dataset_code,
        seriesCode: series_code,
        seriesName: series_name,
        country,
        period: currentPeriod,
        value: Number(currentValue),
      });
    }

    return rows;
  }

  // ---------- LOAD ----------

  async saveIndicators(
    rows: TransformedIndicator[],
  ): Promise<number> {
    let savedCount = 0;

    const now = new Date();

    // Date du millésime au format UTC, sans heure.
    const today = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
      ),
    );

    for (const row of rows) {
      const existing = await this.db.economicIndicator.findFirst({
        where: {
          provider: row.provider,
          dataset: row.dataset,
          seriesCode: row.seriesCode,
          period: row.period,
          isLatest: true,
        },
        orderBy: {
          vintageDate: 'desc',
        },
      });

      // Cas 1 : première observation de cette période.
      if (!existing) {
        await this.db.economicIndicator.upsert({
          where: {
            provider_dataset_seriesCode_period_vintageDate: {
              provider: row.provider,
              dataset: row.dataset,
              seriesCode: row.seriesCode,
              period: row.period,
              vintageDate: today,
            },
          },
          update: {
            value: row.value,
            seriesName: row.seriesName,
            country: row.country,
            fetchedAt: now,
            lastSeenAt: now,
            isLatest: true,
          },
          create: {
            provider: row.provider,
            dataset: row.dataset,
            seriesCode: row.seriesCode,
            seriesName: row.seriesName,
            country: row.country,
            period: row.period,
            value: row.value,
            vintageDate: today,
            isLatest: true,
            fetchedAt: now,
            lastSeenAt: now,
          },
        });

        savedCount++;
        continue;
      }

      // Cas 2 : la valeur n'a pas changé.
      // On conserve le millésime existant.
      if (existing.value === row.value) {
        await this.db.economicIndicator.update({
          where: {
            id: existing.id,
          },
          data: {
            seriesName: row.seriesName,
            country: row.country,
            fetchedAt: now,
            lastSeenAt: now,
          },
        });

        savedCount++;
        continue;
      }

      // Cas 3 : une nouvelle valeur est détectée.
      // On désactive l'ancien millésime.
      await this.db.economicIndicator.updateMany({
        where: {
          provider: row.provider,
          dataset: row.dataset,
          seriesCode: row.seriesCode,
          period: row.period,
          isLatest: true,
        },
        data: {
          isLatest: false,
        },
      });

      // On crée le nouveau millésime.
      // Si une observation existe déjà aujourd'hui,
      // elle est actualisée au lieu de créer un doublon.
      await this.db.economicIndicator.upsert({
        where: {
          provider_dataset_seriesCode_period_vintageDate: {
            provider: row.provider,
            dataset: row.dataset,
            seriesCode: row.seriesCode,
            period: row.period,
            vintageDate: today,
          },
        },
        update: {
          value: row.value,
          seriesName: row.seriesName,
          country: row.country,
          fetchedAt: now,
          lastSeenAt: now,
          isLatest: true,
        },
        create: {
          provider: row.provider,
          dataset: row.dataset,
          seriesCode: row.seriesCode,
          seriesName: row.seriesName,
          country: row.country,
          period: row.period,
          value: row.value,
          vintageDate: today,
          isLatest: true,
          fetchedAt: now,
          lastSeenAt: now,
        },
      });

      savedCount++;
    }

    this.logger.log(
      `${savedCount} observations traitées dans economic_indicators`,
    );

    return savedCount;
  }

  // ---------- PIPELINE ----------

  async syncSeries(
    provider: string,
    dataset: string,
    seriesCode: string,
    country: string | null = null,
  ): Promise<number> {
    const raw = await this.fetchSeries(
      provider,
      dataset,
      seriesCode,
    );

    const rows = this.transformSeries(raw, country);

    return this.saveIndicators(rows);
  }

  /**
   * Synchronise toutes les séries configurées.
   */
  async syncAll(): Promise<void> {
    this.logger.log(
      `Démarrage de la synchronisation de ${SERIES_TO_SYNC.length} série(s)...`,
    );

    for (const config of SERIES_TO_SYNC) {
      try {
        const count = await this.syncSeries(
          config.provider,
          config.dataset,
          config.seriesCode,
          config.country,
        );

        this.logger.log(
          `OK ${config.provider}/${config.dataset}/${config.seriesCode} : ${count} lignes`,
        );
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : String(error);

        this.logger.error(
          `ECHEC ${config.provider}/${config.dataset}/${config.seriesCode} : ${message}`,
        );
      }
    }

    this.logger.log('Synchronisation terminée.');
  }

  // ---------- LECTURE (API) ----------

  /**
   * Récupère les indicateurs avec filtres optionnels.
   * Conserve les différents millésimes pour permettre
   * la consultation de l'historique.
   */
  async findIndicators(filters: FindIndicatorsDto) {
    const where: any = {};

    if (filters.country) {
      where.country = filters.country;
    }

    if (filters.dataset) {
      where.dataset = filters.dataset;
    }

    if (filters.provider) {
      where.provider = filters.provider;
    }

    if (filters.seriesCode) {
      where.seriesCode = filters.seriesCode;
    }

    return this.db.economicIndicator.findMany({
      where,
      orderBy: [
        { seriesCode: 'asc' },
        { period: 'asc' },
        { vintageDate: 'asc' },
      ],
    });
  }

  /**
   * Liste les séries distinctes présentes en base.
   */
  async listAvailableSeries() {
    const rows = await this.db.economicIndicator.findMany({
      distinct: [
        'provider',
        'dataset',
        'seriesCode',
      ],
      select: {
        provider: true,
        dataset: true,
        seriesCode: true,
        seriesName: true,
        country: true,
        fetchedAt: true,
      },
      orderBy: {
        seriesCode: 'asc',
      },
    });

    return rows;
  }

  // ---------- ORDONNANCEMENT ----------

  /**
   * Synchronisation automatique quotidienne à 6h00.
   */
  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async handleDailySync() {
    this.logger.log(
      '--- Lancement du sync quotidien UEMOA (cron) ---',
    );

    await this.syncAll();
  }
}
