import { World } from '../world/World';
import { Character } from '../characters/Character';
import { IControllable } from '../interfaces/IControllable';
import { IWorldEntity } from '../interfaces/IWorldEntity';
import { ISpawnPoint } from '../interfaces/ISpawnPoint';
export declare abstract class NetworkSession {
    world: World;
    playerId: string;
    roomId: string;
    serverUrl: string;
    constructor(serverUrl: string, roomId: string);
    attach(world: World): void;
    beforeWorldUpdate(timeStep: number, unscaledTimeStep: number): void;
    afterWorldUpdate(timeStep: number, unscaledTimeStep: number): void;
    handleKeyboardEvent(event: KeyboardEvent, code: string, pressed: boolean): void;
    handleMouseMove(event: MouseEvent, deltaX: number, deltaY: number): void;
    handleMouseButton(event: MouseEvent, code: string, pressed: boolean): void;
    handleMouseWheel(event: WheelEvent, value: number): void;
    onEntityAdded(entity: IWorldEntity): void;
    onCharacterTakeControl(character: Character): void;
    onCharacterStartControlling(character: Character, controllable: IControllable): void;
    onCharacterStopControlling(character: Character): void;
    beforeLaunchScenario(scenarioId: string): void;
    afterLaunchScenario(scenarioId: string): void;
    beforeRestartScenario(scenarioId: string): void;
    afterRestartScenario(scenarioId: string): void;
    shouldSkipSpawnPoint(spawnPoint: ISpawnPoint): boolean;
}
