import * as THREE from 'three';
import { ISpawnPoint, SpawnPointSpawnOptions } from '../interfaces/ISpawnPoint';
import { World } from '../world/World';
import { LoadingManager } from '../core/LoadingManager';
export declare class VehicleSpawnPoint implements ISpawnPoint {
    type: string;
    driver: string;
    firstAINode: string;
    private object;
    constructor(object: THREE.Object3D);
    spawn(loadingManager: LoadingManager, world: World, options?: SpawnPointSpawnOptions): void;
    private getNewVehicleByType;
}
