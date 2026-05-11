import { Character } from '../characters/Character';
import { Vehicle } from '../vehicles/Vehicle';
import { NetworkEntityKind } from './NetworkTypes';
export declare class NetworkEntityFactory {
    private loader;
    constructor();
    createCharacter(): Promise<Character>;
    createVehicle(kind: NetworkEntityKind): Promise<Vehicle>;
    private getVehicleAssetPath;
    private buildVehicle;
}
