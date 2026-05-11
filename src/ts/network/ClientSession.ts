import * as THREE from 'three';

import { Character } from '../characters/Character';
import { IWorldEntity } from '../interfaces/IWorldEntity';
import { Vehicle } from '../vehicles/Vehicle';
import { World } from '../world/World';
import { NetworkClientController } from './NetworkClientController';
import { NetworkEntityFactory } from './NetworkEntityFactory';
import { NetworkSession } from './NetworkSession';
import { ClientToServerMessage, ServerToClientMessage } from './protocol';
import { CharacterSnapshot, EntitySnapshot, PlayerControlState, RemoteInputState, VehicleSnapshot } from './NetworkTypes';

export class ClientSession extends NetworkSession
{
	private socket: WebSocket;
	private entityFactory: NetworkEntityFactory = new NetworkEntityFactory();
	private controller: NetworkClientController;
	private pressedCodes: string[] = [];
	private lastSentState: string = '';
	private sendTimer: number = 0;
	private pendingEntities: { [networkId: string]: boolean } = {};
	private playerStates: { [playerId: string]: PlayerControlState } = {};
	private latestSnapshots: { [networkId: string]: EntitySnapshot } = {};
	private localControlledEntityId: string = null;
	private scenarioResetToken: number = 0;

	constructor(serverUrl: string, roomId: string)
	{
		super(serverUrl, roomId);
	}

	public attach(world: World): void
	{
		super.attach(world);
		this.controller = new NetworkClientController(world, this);
		this.world.inputManager.setInputReceiver(this.controller);
		this.socket = new WebSocket(this.serverUrl);
		this.socket.addEventListener('open', () =>
		{
			this.send({ type: 'join_room', roomId: this.roomId, role: 'client' });
		});
		this.socket.addEventListener('message', (event) =>
		{
			const message = JSON.parse(event.data) as ServerToClientMessage;
			this.onMessage(message);
		});
	}

	public afterWorldUpdate(timeStep: number, unscaledTimeStep: number): void
	{
		this.sendTimer += unscaledTimeStep;
		if (this.sendTimer >= 1 / 20)
		{
			this.sendTimer = 0;
			this.sendInputState();
		}
	}

	public handleKeyboardEvent(event: KeyboardEvent, code: string, pressed: boolean): void
	{
		this.updatePressedCode(code, pressed);
	}

	public handleMouseButton(event: MouseEvent, code: string, pressed: boolean): void
	{
		this.updatePressedCode(code, pressed);
	}

	public onEntityAdded(entity: IWorldEntity): void
	{
		this.world.entityRegistry.register(entity as any);
	}

	private onMessage(message: ServerToClientMessage): void
	{
		if (message.type === 'assign_player')
		{
			this.playerId = message.playerId;
			return;
		}

		if (message.type === 'launch_scenario')
		{
			this.resetScenarioState();
			return;
		}

		if (message.type === 'restart_scenario')
		{
			this.resetScenarioState();
			return;
		}

		if (message.type === 'world_snapshot')
		{
			this.applyWorldSnapshot(message.entities, message.players);
			return;
		}
	}

	private applyWorldSnapshot(entities: EntitySnapshot[], players: PlayerControlState[]): void
	{
		players.forEach((playerState) =>
		{
			this.playerStates[playerState.playerId] = playerState;
		});

		const receivedIds: string[] = [];
		entities.forEach((snapshot) =>
		{
			this.latestSnapshots[snapshot.networkId] = snapshot;
			receivedIds.push(snapshot.networkId);
			this.ensureEntity(snapshot);
			const entity = this.world.entityRegistry.get(snapshot.networkId);
			if (entity !== undefined)
			{
				this.applySnapshot(entity as any, snapshot);
			}
		});

		this.world.entityRegistry.allIds().forEach((networkId) =>
		{
			if (receivedIds.indexOf(networkId) === -1)
			{
				const entity = this.world.entityRegistry.get(networkId) as any;
				if (entity !== undefined)
				{
					this.world.remove(entity);
					this.world.entityRegistry.unregister(networkId);
				}
				delete this.latestSnapshots[networkId];
			}
		});

		const localState = this.playerStates[this.playerId];
		if (localState !== undefined)
		{
			this.localControlledEntityId = localState.controlledEntityId || localState.characterId;
			this.world.networkFollowTarget = this.world.entityRegistry.get(this.localControlledEntityId) as any;
		}
	}

	private ensureEntity(snapshot: EntitySnapshot): void
	{
		if (this.world.entityRegistry.has(snapshot.networkId) || this.pendingEntities[snapshot.networkId]) return;
		this.pendingEntities[snapshot.networkId] = true;
		const resetToken = this.scenarioResetToken;

		if (snapshot.kind === 'character')
		{
			this.entityFactory.createCharacter().then((character) =>
			{
				if (resetToken !== this.scenarioResetToken || this.latestSnapshots[snapshot.networkId] === undefined)
				{
					delete this.pendingEntities[snapshot.networkId];
					return;
				}
				character.networkId = snapshot.networkId;
				character.networkMode = 'replica';
				character.networkOwnerId = snapshot.networkOwnerId;
				this.world.add(character);
				character.setPhysicsEnabled(false);
				const latestSnapshot = this.latestSnapshots[snapshot.networkId];
				if (latestSnapshot !== undefined)
				{
					this.applySnapshot(character, latestSnapshot);
				}
				if (this.localControlledEntityId === snapshot.networkId)
				{
					this.world.networkFollowTarget = character;
				}
				delete this.pendingEntities[snapshot.networkId];
			}).catch(() => delete this.pendingEntities[snapshot.networkId]);
		}
		else
		{
			this.entityFactory.createVehicle(snapshot.kind).then((vehicle) =>
			{
				if (resetToken !== this.scenarioResetToken || this.latestSnapshots[snapshot.networkId] === undefined)
				{
					delete this.pendingEntities[snapshot.networkId];
					return;
				}
				vehicle.networkId = snapshot.networkId;
				vehicle.networkMode = 'replica';
				vehicle.networkOwnerId = snapshot.networkOwnerId;
				this.world.add(vehicle);
				vehicle.replicaWheelStates = [];
				const latestSnapshot = this.latestSnapshots[snapshot.networkId];
				if (latestSnapshot !== undefined)
				{
					this.applySnapshot(vehicle, latestSnapshot);
				}
				if (this.localControlledEntityId === snapshot.networkId)
				{
					this.world.networkFollowTarget = vehicle;
				}
				delete this.pendingEntities[snapshot.networkId];
			}).catch(() => delete this.pendingEntities[snapshot.networkId]);
		}
	}

	private applySnapshot(entity: any, snapshot: EntitySnapshot): void
	{
		entity.networkOwnerId = snapshot.networkOwnerId;

		if (snapshot.kind === 'character')
		{
			this.applyCharacterSnapshot(entity as Character, snapshot);
		}
		else
		{
			this.applyVehicleSnapshot(entity as Vehicle, snapshot);
		}
	}

	private applyCharacterSnapshot(character: Character, snapshot: CharacterSnapshot): void
	{
		character.setPosition(snapshot.position.x, snapshot.position.y, snapshot.position.z);
		character.quaternion.set(snapshot.quaternion.x, snapshot.quaternion.y, snapshot.quaternion.z, snapshot.quaternion.w);
		character.setOrientation(new THREE.Vector3(snapshot.orientation.x, snapshot.orientation.y, snapshot.orientation.z), true);
		if (snapshot.animation.length > 0 && character.currentAnimation !== snapshot.animation)
		{
			character.setAnimation(snapshot.animation, 0.05);
		}
	}

	private applyVehicleSnapshot(vehicle: Vehicle, snapshot: VehicleSnapshot): void
	{
		vehicle.position.set(snapshot.position.x, snapshot.position.y, snapshot.position.z);
		vehicle.quaternion.set(snapshot.quaternion.x, snapshot.quaternion.y, snapshot.quaternion.z, snapshot.quaternion.w);
		vehicle.replicaWheelStates = snapshot.wheels;
		vehicle.updateMatrixWorld();
	}

	private resetScenarioState(): void
	{
		this.scenarioResetToken++;
		this.world.networkFollowTarget = undefined;
		this.localControlledEntityId = null;
		this.latestSnapshots = {};
		this.playerStates = {};
		this.pendingEntities = {};
		this.world.entityRegistry.allIds().forEach((networkId) =>
		{
			const entity = this.world.entityRegistry.get(networkId) as any;
			if (entity !== undefined)
			{
				this.world.remove(entity);
				this.world.entityRegistry.unregister(networkId);
			}
		});
	}

	private sendInputState(): void
	{
		const state = this.createInputState();
		const serialized = JSON.stringify(state);
		if (serialized !== this.lastSentState)
		{
			this.lastSentState = serialized;
			this.send({ type: 'input_update', state });
		}
	}

	private createInputState(): RemoteInputState
	{
		const target = new THREE.Vector3();
		if (this.world.networkFollowTarget !== undefined)
		{
			this.world.networkFollowTarget.getWorldPosition(target);
		}
		const lookVector = new THREE.Vector3().subVectors(target, this.world.camera.position);
		if (lookVector.lengthSq() === 0)
		{
			lookVector.set(0, 0, 1);
		}
		return {
			pressedCodes: this.pressedCodes.slice(),
			lookVector: { x: lookVector.x, y: lookVector.y, z: lookVector.z },
		};
	}

	private updatePressedCode(code: string, pressed: boolean): void
	{
		const index = this.pressedCodes.indexOf(code);
		if (pressed && index === -1)
		{
			this.pressedCodes.push(code);
		}
		else if (!pressed && index > -1)
		{
			this.pressedCodes.splice(index, 1);
		}
	}

	private send(message: ClientToServerMessage | any): void
	{
		if (this.socket !== undefined && this.socket.readyState === WebSocket.OPEN)
		{
			this.socket.send(JSON.stringify(message));
		}
	}
}
