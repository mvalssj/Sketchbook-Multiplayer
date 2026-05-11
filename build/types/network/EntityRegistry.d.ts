import { NetworkEntity } from './NetworkTypes';
export declare class EntityRegistry {
    private entities;
    register(entity: NetworkEntity): void;
    unregister(networkId: string): void;
    get(networkId: string): NetworkEntity;
    has(networkId: string): boolean;
    allIds(): string[];
}
