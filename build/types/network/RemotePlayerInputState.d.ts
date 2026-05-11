import * as THREE from 'three';
import { RemoteInputState } from './NetworkTypes';
export declare class RemotePlayerInputStateStore {
    pressedCodes: string[];
    lookVector: THREE.Vector3;
    apply(state: RemoteInputState): void;
}
