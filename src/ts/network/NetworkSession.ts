import { World } from '../world/World';
import { Character } from '../characters/Character';
import { IControllable } from '../interfaces/IControllable';
import { IWorldEntity } from '../interfaces/IWorldEntity';
import { ISpawnPoint } from '../interfaces/ISpawnPoint';

export abstract class NetworkSession
{
	public world: World;
	public playerId: string;
	public roomId: string;
	public serverUrl: string;

	constructor(serverUrl: string, roomId: string)
	{
		this.serverUrl = serverUrl;
		this.roomId = roomId;
	}

	public attach(world: World): void
	{
		this.world = world;
	}

	public beforeWorldUpdate(timeStep: number, unscaledTimeStep: number): void
	{
		return;
	}

	public afterWorldUpdate(timeStep: number, unscaledTimeStep: number): void
	{
		return;
	}

	public handleKeyboardEvent(event: KeyboardEvent, code: string, pressed: boolean): void
	{
		return;
	}

	public handleMouseMove(event: MouseEvent, deltaX: number, deltaY: number): void
	{
		return;
	}

	public handleMouseButton(event: MouseEvent, code: string, pressed: boolean): void
	{
		return;
	}

	public handleMouseWheel(event: WheelEvent, value: number): void
	{
		return;
	}

	public onEntityAdded(entity: IWorldEntity): void
	{
		return;
	}

	public onCharacterTakeControl(character: Character): void
	{
		return;
	}

	public onCharacterStartControlling(character: Character, controllable: IControllable): void
	{
		return;
	}

	public onCharacterStopControlling(character: Character): void
	{
		return;
	}

	public beforeLaunchScenario(scenarioId: string): void
	{
		return;
	}

	public afterLaunchScenario(scenarioId: string): void
	{
		return;
	}

	public beforeRestartScenario(scenarioId: string): void
	{
		return;
	}

	public afterRestartScenario(scenarioId: string): void
	{
		return;
	}

	public shouldSkipSpawnPoint(spawnPoint: ISpawnPoint): boolean
	{
		return false;
	}
}
