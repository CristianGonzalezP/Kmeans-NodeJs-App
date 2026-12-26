
import { Module }                      from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule }               from '@nestjs/typeorm';

import { StudyArea }     from './spatial/entities/study-area.entity';
import { DataPoint }     from './spatial/entities/data-point.entity';
import { SpatialModule } from './spatial/spatial.module';

@Module({

  imports: [
    // Carga variables desde .env en local y desde el entorno en Render
    ConfigModule.forRoot({ isGlobal: true }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const databaseUrl = config.get<string>('DATABASE_URL');
        const isNeonOrProd = Boolean(databaseUrl && !databaseUrl.includes('localhost'));

        // Si existe DATABASE_URL (ej. Neon), la usa directamente
        if (databaseUrl) {
          return {
            type: 'postgres',
            url: databaseUrl,
            entities: [StudyArea, DataPoint],
            synchronize: true,
            ssl: isNeonOrProd ? { rejectUnauthorized: false } : false,
          };
        }

        // Respaldo para tu PostgreSQL local en Windows
        return {
          type: 'postgres',
          host: config.get<string>('DB_HOST', 'localhost'),
          port: config.get<number>('DB_PORT', 5432),
          username: config.get<string>('DB_USER', 'postgres'),
          password: config.get<string>('DB_PASS', 'tu_password'),
          database: config.get<string>('DB_NAME', 'kmeans_db'),
          entities: [StudyArea, DataPoint],
          synchronize: true,
        };
      },
    }),
    SpatialModule,
  ],

})

export class AppModule {}
