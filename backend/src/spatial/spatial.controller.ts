
import { Controller, Post, Get, Body, Param, Query } from '@nestjs/common';
import { SpatialService } from './spatial.service';
import type { Polygon } from 'geojson';

@Controller('spatial')
export class SpatialController {

  constructor(private readonly spatialService: SpatialService) {

  }

  @Post('areas')
  createArea(@Body() body: { name?: string; geometry: Polygon }) {
    return this.spatialService.createStudyArea(body.name || 'Zona 1', body.geometry);
  }

  @Post('areas/:id/seed')
  seedPoints(@Param('id') id: string, @Body('count') count?: number) {
    return this.spatialService.seedRandomPointsInArea(+id, count || 150);
  }

  @Get('areas/:id/kmeans')
  getKMeans(@Param('id') id: string, @Query('k') k?: string) {
    return this.spatialService.runKMeans(+id, Number(k) || 4);
  }

}
