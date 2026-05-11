import { Character } from '../characters/Character';
import { Vehicle } from '../vehicles/Vehicle';
import { World } from '../world/World';
import { LoadingManager } from '../core/LoadingManager';
export interface SpawnPointSpawnOptions {
    skip?: boolean;
    takeControl?: boolean;
    networkOwnerId?: string | null;
    driver?: string;
    onCharacterSpawned?: (character: Character) => void;
    onVehicleSpawned?: (vehicle: Vehicle) => void;
}
export interface ISpawnPoint {
    spawn(loadingManager: LoadingManager, world: World, options?: SpawnPointSpawnOptions): void;
}
