import { Character } from '../characters/Character';
import { Vehicle } from '../vehicles/Vehicle';
export declare type NetworkMode = 'authority' | 'replica';
export declare type NetworkEntityKind = 'character' | 'car' | 'airplane' | 'helicopter';
export interface Vector3State {
    x: number;
    y: number;
    z: number;
}
export interface QuaternionState {
    x: number;
    y: number;
    z: number;
    w: number;
}
export interface WheelState {
    position: Vector3State;
    quaternion: QuaternionState;
}
export interface CharacterSnapshot {
    kind: 'character';
    networkId: string;
    networkOwnerId: string | null;
    position: Vector3State;
    quaternion: QuaternionState;
    orientation: Vector3State;
    animation: string;
    seatVehicleId: string | null;
    seatIndex: number;
}
export interface VehicleSnapshot {
    kind: 'car' | 'airplane' | 'helicopter';
    networkId: string;
    networkOwnerId: string | null;
    position: Vector3State;
    quaternion: QuaternionState;
    wheels: WheelState[];
    controllingCharacterId: string | null;
}
export declare type EntitySnapshot = CharacterSnapshot | VehicleSnapshot;
export interface PlayerControlState {
    playerId: string;
    characterId: string | null;
    controlledEntityId: string | null;
}
export interface RemoteInputState {
    pressedCodes: string[];
    lookVector: Vector3State;
}
export declare type NetworkEntity = Character | Vehicle;
