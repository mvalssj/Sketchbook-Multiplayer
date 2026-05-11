import { World } from '../world/World';
import { EntityType } from '../enums/EntityType';
import { IUpdatable } from './IUpdatable';
export interface IWorldEntity extends IUpdatable {
    entityType: EntityType;
    networkId?: string;
    networkMode?: 'authority' | 'replica';
    networkOwnerId?: string | null;
    addToWorld(world: World): void;
    removeFromWorld(world: World): void;
}
