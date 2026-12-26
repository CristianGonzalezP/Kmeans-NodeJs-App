
import { Module } from '@nestjs/common';

import { TypeOrmModule } from '@nestjs/typeorm';
import { StudyArea } from './entities/study-area.entity';
import { DataPoint } from './entities/data-point.entity';

import { SpatialService } from './spatial.service';
import { SpatialController } from './spatial.controller';

@Module({

  imports: [TypeOrmModule.forFeature([StudyArea, DataPoint])],
  controllers: [SpatialController],
  providers: [SpatialService],

})

export class SpatialModule {}
