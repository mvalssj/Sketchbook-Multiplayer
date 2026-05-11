import * as THREE from 'three';
import { RemoteInputState } from './NetworkTypes';

export class RemotePlayerInputStateStore
{
	public pressedCodes: string[] = [];
	public lookVector: THREE.Vector3 = new THREE.Vector3(0, 0, 1);

	public apply(state: RemoteInputState): void
	{
		this.pressedCodes = state.pressedCodes.slice();
		this.lookVector.set(state.lookVector.x, state.lookVector.y, state.lookVector.z);
		if (this.lookVector.lengthSq() === 0)
		{
			this.lookVector.set(0, 0, 1);
		}
	}
}
