import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';

import { Character } from '../characters/Character';
import { LoadingManager } from '../core/LoadingManager';
import { IControllable } from '../interfaces/IControllable';
import { SpawnPointSpawnOptions, ISpawnPoint } from '../interfaces/ISpawnPoint';
import { IWorldEntity } from '../interfaces/IWorldEntity';
import { Vehicle } from '../vehicles/Vehicle';
import { CharacterSpawnPoint } from '../world/CharacterSpawnPoint';
import { Scenario } from '../world/Scenario';
import { VehicleSpawnPoint } from '../world/VehicleSpawnPoint';
import { World } from '../world/World';
import { NetworkSession } from './NetworkSession';
import { ClientToServerMessage, ServerToClientMessage } from './protocol';
import { CharacterSnapshot, EntitySnapshot, PlayerControlState, VehicleSnapshot, Vector3State, WheelState } from './NetworkTypes';
import { RemotePlayerInputStateStore } from './RemotePlayerInputState';

export class HostSession extends NetworkSession
{
	private socket: WebSocket;
	private assetLoader: GLTFLoader = new GLTFLoader();
	private remoteInputs: { [playerId: string]: RemotePlayerInputStateStore } = {};
	private playerCharacters: { [playerId: string]: Character } = {};
	private playerControlledEntities: { [playerId: string]: string } = {};
	private snapshotTimer: number = 0;
	private entityIdCounter: number = 0;
	private playerOrder: string[] = [];
	private reservedSpawnPoints: ISpawnPoint[] = [];
	private playerSpawnAssignments: { [playerId: string]: number } = {};

	constructor(serverUrl: string, roomId: string)
	{
		super(serverUrl, roomId);
	}

	public attach(world: World): void
	{
		super.attach(world);
		this.socket = new WebSocket(this.serverUrl);
		this.socket.addEventListener('open', () =>
		{
			this.send({ type: 'join_room', roomId: this.roomId, role: 'host' });
		});
		this.socket.addEventListener('message', (event) =>
		{
			const message = JSON.parse(event.data) as ServerToClientMessage;
			this.onMessage(message);
		});
	}

	public beforeWorldUpdate(timeStep: number, unscaledTimeStep: number): void
	{
		Object.keys(this.remoteInputs).forEach((playerId) =>
		{
			if (playerId === this.playerId) return;

			const character = this.playerCharacters[playerId];
			if (character === undefined) return;

			const inputState = this.remoteInputs[playerId];
			character.setViewVector(inputState.lookVector);

			if (character.controlledObject !== undefined)
			{
				this.applyPressedCodes(character.controlledObject, inputState.pressedCodes);
				this.playerControlledEntities[playerId] = character.controlledObject.networkId;
			}
			else
			{
				this.applyPressedCodes(character, inputState.pressedCodes);
				this.playerControlledEntities[playerId] = character.networkId;
			}
		});
	}

	public afterWorldUpdate(timeStep: number, unscaledTimeStep: number): void
	{
		this.snapshotTimer += unscaledTimeStep;
		if (this.snapshotTimer >= 1 / 15)
		{
			this.snapshotTimer = 0;
			this.broadcastSnapshot();
		}
	}

	public onEntityAdded(entity: IWorldEntity): void
	{
		if (entity.networkId === undefined)
		{
			entity.networkId = this.generateEntityId(entity.entityType.toString());
		}
		if (entity.networkMode === undefined)
		{
			entity.networkMode = 'authority';
		}
		this.world.entityRegistry.register(entity as any);
	}

	public onCharacterTakeControl(character: Character): void
	{
		if (this.playerId === undefined) return;
		character.networkMode = 'authority';
		character.networkOwnerId = this.playerId;
		if (character.networkId === undefined)
		{
			character.networkId = this.generateEntityId('character');
		}
		this.playerCharacters[this.playerId] = character;
		this.playerControlledEntities[this.playerId] = character.controlledObject?.networkId || character.networkId;
		this.world.entityRegistry.register(character);
	}

	public onCharacterStartControlling(character: Character, controllable: IControllable): void
	{
		if (character.networkOwnerId !== null && character.networkOwnerId !== undefined)
		{
			controllable.networkOwnerId = character.networkOwnerId;
			this.playerControlledEntities[character.networkOwnerId] = controllable.networkId;
		}
	}

	public onCharacterStopControlling(character: Character): void
	{
		if (character.networkOwnerId !== null && character.networkOwnerId !== undefined)
		{
			this.playerControlledEntities[character.networkOwnerId] = character.networkId;
		}
	}

	public beforeLaunchScenario(scenarioId: string): void
	{
		this.prepareScenarioAssignments(scenarioId);
		this.send({ type: 'launch_scenario', scenarioId });
	}

	public afterLaunchScenario(scenarioId: string): void
	{
		this.spawnPlayersForScenario(scenarioId);
	}

	public beforeRestartScenario(scenarioId: string): void
	{
		this.send({ type: 'restart_scenario', scenarioId });
	}

	public shouldSkipSpawnPoint(spawnPoint: ISpawnPoint): boolean
	{
		return this.reservedSpawnPoints.indexOf(spawnPoint) > -1;
	}

	private onMessage(message: ServerToClientMessage): void
	{
		if (message.type === 'assign_player')
		{
			this.playerId = message.playerId;
			if (this.playerOrder.indexOf(this.playerId) === -1)
			{
				this.playerOrder.unshift(this.playerId);
			}
			if (this.world.activeScenario !== undefined)
			{
				const localCharacter = this.playerCharacters[this.playerId];
				if (localCharacter !== undefined)
				{
					localCharacter.takeControl();
					this.world.networkFollowTarget = (localCharacter.controlledObject as any) || localCharacter;
				}
				else
				{
					this.spawnJoinedPlayer(this.playerId);
				}
			}
			return;
		}

		if (message.type === 'peer_joined')
		{
			this.registerPlayer(message.playerId);
			this.spawnJoinedPlayer(message.playerId);
			return;
		}

		if (message.type === 'peer_left')
		{
			this.removeRemotePlayer(message.playerId);
			this.playerOrder = this.playerOrder.filter((playerId) => playerId !== message.playerId);
			delete this.playerSpawnAssignments[message.playerId];
			return;
		}

		if (message.type === 'input_update' && message.playerId !== undefined)
		{
			if (this.remoteInputs[message.playerId] === undefined)
			{
				this.remoteInputs[message.playerId] = new RemotePlayerInputStateStore();
			}
			this.remoteInputs[message.playerId].apply(message.state);
		}
	}

	private registerPlayer(playerId: string): void
	{
		if (this.playerOrder.indexOf(playerId) === -1)
		{
			this.playerOrder.push(playerId);
		}
		this.remoteInputs[playerId] = this.remoteInputs[playerId] || new RemotePlayerInputStateStore();
	}

	private prepareScenarioAssignments(scenarioId: string): void
	{
		this.reservedSpawnPoints = [];
		this.playerCharacters = {};
		this.playerControlledEntities = {};
		this.playerSpawnAssignments = {};
		if (this.world.inputManager.inputReceiver !== undefined)
		{
			this.world.inputManager.setInputReceiver(this.world.cameraOperator);
		}
		this.world.networkFollowTarget = undefined;

		const scenario = this.getScenarioById(scenarioId);
		if (!scenario) return;

		this.reservedSpawnPoints = scenario.getSpawnPoints().filter((spawnPoint) =>
			spawnPoint instanceof CharacterSpawnPoint ||
			(spawnPoint instanceof VehicleSpawnPoint && spawnPoint.driver === 'player')
		);
	}

	private spawnJoinedPlayer(playerId: string): void
	{
		if (!this.world.activeScenario) return;
		if (this.playerCharacters[playerId] !== undefined) return;

		const scenario = this.world.activeScenario;
		const playerSpawns = scenario.getSpawnPoints().filter((spawnPoint) =>
			spawnPoint instanceof CharacterSpawnPoint ||
			(spawnPoint instanceof VehicleSpawnPoint && spawnPoint.driver === 'player')
		);
		const loadingManager = this.getScenarioLoadingManager();
		const spawnIndex = this.getAssignedSpawnIndex(playerId, playerSpawns.length);
		const spawnPoint = spawnIndex >= 0 ? playerSpawns[spawnIndex] : undefined;

		if (spawnPoint !== undefined)
		{
			this.spawnPlayerAtSpawnPoint(playerId, spawnPoint, loadingManager);
		}
		else
		{
			this.spawnRemotePlayerFallback(playerId, loadingManager);
		}
	}

	private getAssignedSpawnIndex(playerId: string, spawnCount: number): number
	{
		if (this.playerSpawnAssignments[playerId] !== undefined)
		{
			return this.playerSpawnAssignments[playerId];
		}

		for (let index = 0; index < spawnCount; index++)
		{
			const taken = Object.keys(this.playerSpawnAssignments).some((assignedPlayerId) => this.playerSpawnAssignments[assignedPlayerId] === index);
			if (!taken)
			{
				this.playerSpawnAssignments[playerId] = index;
				return index;
			}
		}

		return -1;
	}

	private spawnPlayersForScenario(scenarioId: string): void
	{
		const scenario = this.getScenarioById(scenarioId) || this.world.activeScenario;
		if (!scenario) return;

		const playerSpawns = scenario.getSpawnPoints().filter((spawnPoint) =>
			spawnPoint instanceof CharacterSpawnPoint ||
			(spawnPoint instanceof VehicleSpawnPoint && spawnPoint.driver === 'player')
		);
		const loadingManager = this.getScenarioLoadingManager();
		const orderedPlayers = this.getOrderedPlayers();
		orderedPlayers.forEach((playerId) =>
		{
			const spawnIndex = this.getAssignedSpawnIndex(playerId, playerSpawns.length);
			const spawnPoint = spawnIndex >= 0 ? playerSpawns[spawnIndex] : undefined;
			if (spawnPoint !== undefined)
			{
				this.spawnPlayerAtSpawnPoint(playerId, spawnPoint, loadingManager);
			}
			else
			{
				this.spawnRemotePlayerFallback(playerId, loadingManager);
			}
		});
	}

	private spawnPlayerAtSpawnPoint(playerId: string, spawnPoint: ISpawnPoint, loadingManager: LoadingManager): void
	{
		const options: SpawnPointSpawnOptions = {
			takeControl: playerId === this.playerId,
			networkOwnerId: playerId,
			onCharacterSpawned: (character) =>
			{
				character.networkMode = 'authority';
				character.networkOwnerId = playerId;
				character.networkId = character.networkId || this.generateEntityId('character');
				character.setViewVector(new THREE.Vector3(0, 0, 1));
				this.playerCharacters[playerId] = character;
				this.playerControlledEntities[playerId] = character.controlledObject?.networkId || character.networkId;
				this.remoteInputs[playerId] = this.remoteInputs[playerId] || new RemotePlayerInputStateStore();
				if (playerId === this.playerId)
				{
					character.takeControl();
					this.world.networkFollowTarget = (character.controlledObject as any) || character;
				}
			},
			onVehicleSpawned: (vehicle) =>
			{
				vehicle.networkMode = 'authority';
				vehicle.networkOwnerId = playerId;
				vehicle.networkId = vehicle.networkId || this.generateEntityId('vehicle');
			}
		};
		spawnPoint.spawn(loadingManager, this.world, options);
	}

	private spawnRemotePlayerFallback(playerId: string, loadingManager: LoadingManager): void
	{
		if (this.playerCharacters[playerId] !== undefined) return;

		loadingManager.loadGLTF('build/assets/boxman.glb', (model) =>
		{
			const character = new Character(model);
			const basePosition = this.getSpawnBasePosition();
			character.setPosition(basePosition.x + (Object.keys(this.playerCharacters).length * 1.5), basePosition.y, basePosition.z + 2);
			character.setOrientation(new THREE.Vector3(0, 0, 1), true);
			character.networkId = this.generateEntityId('character');
			character.networkMode = 'authority';
			character.networkOwnerId = playerId;
			character.setViewVector(new THREE.Vector3(0, 0, 1));
			this.playerCharacters[playerId] = character;
			this.playerControlledEntities[playerId] = character.networkId;
			this.remoteInputs[playerId] = this.remoteInputs[playerId] || new RemotePlayerInputStateStore();
			this.world.add(character);
			if (playerId === this.playerId)
			{
				character.takeControl();
				this.world.networkFollowTarget = character;
			}
		});
	}

	private removeRemotePlayer(playerId: string): void
	{
		const character = this.playerCharacters[playerId];
		if (character !== undefined)
		{
			if (character.controlledObject !== undefined)
			{
				character.stopControllingVehicle();
			}
			if (character.occupyingSeat !== null)
			{
				character.leaveSeat();
			}
			this.world.remove(character);
		}
		delete this.playerCharacters[playerId];
		delete this.playerControlledEntities[playerId];
		delete this.remoteInputs[playerId];
	}

	private broadcastSnapshot(): void
	{
		const entities: EntitySnapshot[] = [];
		this.world.characters.forEach((character) =>
		{
			if (character.networkId !== undefined)
			{
				entities.push(this.createCharacterSnapshot(character));
			}
		});
		this.world.vehicles.forEach((vehicle) =>
		{
			if (vehicle.networkId !== undefined)
			{
				entities.push(this.createVehicleSnapshot(vehicle));
			}
		});

		const players: PlayerControlState[] = Object.keys(this.playerControlledEntities).map((playerId) => ({
			playerId,
			characterId: this.playerCharacters[playerId]?.networkId || null,
			controlledEntityId: this.playerControlledEntities[playerId] || null,
		}));

		this.send({ type: 'world_snapshot', entities, players });
	}

	private createCharacterSnapshot(character: Character): CharacterSnapshot
	{
		const worldPosition = new THREE.Vector3();
		const worldQuaternion = new THREE.Quaternion();
		character.getWorldPosition(worldPosition);
		character.getWorldQuaternion(worldQuaternion);

		return {
			kind: 'character',
			networkId: character.networkId,
			networkOwnerId: character.networkOwnerId || null,
			position: this.toVectorState(worldPosition),
			quaternion: { x: worldQuaternion.x, y: worldQuaternion.y, z: worldQuaternion.z, w: worldQuaternion.w },
			orientation: this.toVectorState(character.orientation),
			animation: character.currentAnimation || '',
			seatVehicleId: character.occupyingSeat?.vehicle?.networkId || null,
			seatIndex: character.occupyingSeat ? character.occupyingSeat.vehicle.seats.indexOf(character.occupyingSeat) : -1,
		};
	}

	private createVehicleSnapshot(vehicle: Vehicle): VehicleSnapshot
	{
		const wheels: WheelState[] = vehicle.wheels.map((wheel) => ({
			position: this.toVectorState(wheel.wheelObject.position),
			quaternion: {
				x: wheel.wheelObject.quaternion.x,
				y: wheel.wheelObject.quaternion.y,
				z: wheel.wheelObject.quaternion.z,
				w: wheel.wheelObject.quaternion.w,
			}
		}));

		return {
			kind: vehicle.entityType === 1 ? 'airplane' : vehicle.entityType === 2 ? 'car' : 'helicopter',
			networkId: vehicle.networkId,
			networkOwnerId: vehicle.networkOwnerId || null,
			position: this.toVectorState(vehicle.position),
			quaternion: {
				x: vehicle.quaternion.x,
				y: vehicle.quaternion.y,
				z: vehicle.quaternion.z,
				w: vehicle.quaternion.w,
			},
			wheels,
			controllingCharacterId: vehicle.controllingCharacter?.networkId || null,
		};
	}

	private toVectorState(vector: THREE.Vector3): Vector3State
	{
		return { x: vector.x, y: vector.y, z: vector.z };
	}

	private applyPressedCodes(receiver: any, pressedCodes: string[]): void
	{
		for (const actionName in receiver.actions)
		{
			if (receiver.actions.hasOwnProperty(actionName))
			{
				const binding = receiver.actions[actionName];
				const pressed = binding.eventCodes.some((code: string) => pressedCodes.indexOf(code) > -1);
				receiver.triggerAction(actionName, pressed);
			}
		}
	}

	private getSpawnBasePosition(): THREE.Vector3
	{
		if (this.playerId !== undefined && this.playerCharacters[this.playerId] !== undefined)
		{
			return this.playerCharacters[this.playerId].position.clone();
		}
		if (this.world.characters.length > 0)
		{
			return this.world.characters[0].position.clone();
		}
		return new THREE.Vector3(0, 16, 0);
	}

	private getOrderedPlayers(): string[]
	{
		const players = this.playerOrder.slice();
		if (this.playerId !== undefined && players.indexOf(this.playerId) === -1)
		{
			players.unshift(this.playerId);
		}
		return players;
	}

	private getScenarioById(scenarioId: string): Scenario
	{
		return this.world.scenarios.find((scenario) => scenario.id === scenarioId);
	}

	private getScenarioLoadingManager(): LoadingManager
	{
		return {
			loadGLTF: (path: string, onLoadingFinished: (gltf: any) => void) =>
			{
				this.assetLoader.load(path, onLoadingFinished, undefined, (error) =>
				{
					console.error(error);
				});
			}
		} as LoadingManager;
	}

	private generateEntityId(prefix: string): string
	{
		this.entityIdCounter++;
		return prefix + '-' + this.entityIdCounter;
	}

	private send(message: ClientToServerMessage | any): void
	{
		if (this.socket !== undefined && this.socket.readyState === WebSocket.OPEN)
		{
			this.socket.send(JSON.stringify(message));
		}
	}
}
