import { World } from '../world/World';
export interface BootstrapOptions {
    scenePath?: string;
    mode?: 'single' | 'host' | 'client';
    roomId?: string;
    serverUrl?: string;
}
export declare function bootstrapWorld(options?: BootstrapOptions): World;
