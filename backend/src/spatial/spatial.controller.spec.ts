
import { Test, TestingModule } from '@nestjs/testing';
import { SpatialController }   from './spatial.controller';
import { SpatialService }      from './spatial.service';
import type { Polygon }        from 'geojson';

describe('SpatialController', () => {

  let controller: SpatialController;
  
  // 
  const mockSpatialService = {

    createStudyArea: jest.fn(),
    seedRandomPointsInArea: jest.fn(),
    runKMeans: jest.fn(),

  };

  // Se ejecuta antes de cada it
  beforeEach(async () => {
    
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SpatialController],
      providers  : [{ provide: SpatialService, useValue: mockSpatialService }],
    }).compile();

    controller = module.get<SpatialController>(SpatialController);
    jest.clearAllMocks();

  });

  it('al crear área, si no se envía nombre, debe asignar "Zona 1" por defecto', async () => {
    
    const geom: Polygon = { type: 'Polygon', coordinates: [] };
    await controller.createArea({ geometry: geom });
    expect(mockSpatialService.createStudyArea).toHaveBeenCalledWith('Zona 1', geom);

  });

  it('debe usar 150 puntos por defecto al ejecutar seedPoints', async () => {

    await controller.seedPoints('5');
    expect(mockSpatialService.seedRandomPointsInArea).toHaveBeenCalledWith(5, 150);

  });

  it('debe usar k=4 por defecto al ejecutar getKMeans', async () => {

    await controller.getKMeans('5');
    expect(mockSpatialService.runKMeans).toHaveBeenCalledWith(5, 4);

  });

});
