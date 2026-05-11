import { ISpawnPoint, SpawnPointSpawnOptions } from '../interfaces/ISpawnPoint';
import * as THREE from 'three';
import { World } from './World';
import { Character } from '../characters/Character';
import { LoadingManager } from '../core/LoadingManager';
import * as Utils from '../core/FunctionLibrary';

export class CharacterSpawnPoint implements ISpawnPoint
{
	private object: THREE.Object3D;

	constructor(object: THREE.Object3D)
	{
		this.object = object;
	}

	public spawn(loadingManager: LoadingManager, world: World, options?: SpawnPointSpawnOptions): void
	{
		if (options?.skip) return;

		loadingManager.loadGLTF('build/assets/boxman.glb', (model) =>
		{
			let player = new Character(model);

			let worldPos = new THREE.Vector3();
			this.object.getWorldPosition(worldPos);
			player.setPosition(worldPos.x, worldPos.y, worldPos.z);

			let forward = Utils.getForward(this.object);
			player.setOrientation(forward, true);
			if (options?.networkOwnerId !== undefined)
			{
				player.networkOwnerId = options.networkOwnerId;
			}

			world.add(player);
			options?.onCharacterSpawned?.(player);
			if (options?.takeControl)
			{
				player.takeControl();
			}
		});
	}
}
