
import { Entity, PrimaryGeneratedColumn, Column, Index } from 'typeorm';
import type { Point } from 'geojson';

@Entity('data_points')
export class DataPoint {

  @PrimaryGeneratedColumn()
  id: number;

  @Column({ 
    type: 'float', 
    default: 1 
  })
  weight: number;

  @Index({ spatial: true })
  @Column({
    type: 'geometry',
    spatialFeatureType: 'Point',
    srid: 4326,
  })
  location: Point;

}
