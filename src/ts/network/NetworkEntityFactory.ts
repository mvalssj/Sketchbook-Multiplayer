import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';

import { Character } from '../characters/Character';
import { Airplane } from '../vehicles/Airplane';
import { Car } from '../vehicles/Car';
import { Helicopter } from '../vehicles/Helicopter';
import { Vehicle } from '../vehicles/Vehicle';
import { NetworkEntityKind } from './NetworkTypes';

export class NetworkEntityFactory
{
	private loader: GLTFLoader;

	constructor()
	{
		this.loader = new GLTFLoader();
	}

	public createCharacter(): Promise<Character>
	{
		return new Promise((resolve, reject) =>
		{
			this.loader.load('build/assets/boxman.glb', (gltf) =>
			{
				resolve(new Character(gltf));
			}, undefined, reject);
		});
	}

	public createVehicle(kind: NetworkEntityKind): Promise<Vehicle>
	{
		return new Promise((resolve, reject) =>
		{
			const path = this.getVehicleAssetPath(kind);
			this.loader.load(path, (gltf) =>
			{
				resolve(this.buildVehicle(kind, gltf));
			}, undefined, reject);
		});
	}

	private getVehicleAssetPath(kind: NetworkEntityKind): string
	{
		switch (kind)
		{
			case 'car': return 'build/assets/car.glb';
			case 'airplane': return 'build/assets/airplane.glb';
			case 'helicopter': return 'build/assets/heli.glb';
			default: return 'build/assets/car.glb';
		}
	}

	private buildVehicle(kind: NetworkEntityKind, gltf: any): Vehicle
	{
		switch (kind)
		{
			case 'car': return new Car(gltf);
			case 'airplane': return new Airplane(gltf);
			case 'helicopter': return new Helicopter(gltf);
			default: return new Car(gltf);
		}
	}
}
