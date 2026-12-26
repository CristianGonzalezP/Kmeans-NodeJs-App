
import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';
import type { Polygon } from 'geojson';

@Entity('study_areas')
export class StudyArea {

  @PrimaryGeneratedColumn()
  id: number;

  @Column({ default: 'Área de estudio' })
  name: string;

  @Column({
    type: 'geometry',
    spatialFeatureType: 'Polygon',
    srid: 4326,
  })
  geom: Polygon;
  
}
