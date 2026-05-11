import * as THREE from 'three';

import { IInputReceiver } from '../interfaces/IInputReceiver';
import { KeyBinding } from '../core/KeyBinding';
import { IUpdatable } from '../interfaces/IUpdatable';
import { World } from '../world/World';
import { NetworkSession } from './NetworkSession';

export class NetworkClientController implements IInputReceiver, IUpdatable
{
	public updateOrder: number = 3;
	public actions: { [action: string]: KeyBinding } = {};

	private world: World;
	private session: NetworkSession;

	constructor(world: World, session: NetworkSession)
	{
		this.world = world;
		this.session = session;
		this.world.registerUpdatable(this);
	}

	public handleKeyboardEvent(event: KeyboardEvent, code: string, pressed: boolean): void
	{
		return;
	}

	public handleMouseButton(event: MouseEvent, code: string, pressed: boolean): void
	{
		return;
	}

	public handleMouseMove(event: MouseEvent, deltaX: number, deltaY: number): void
	{
		this.world.cameraOperator.move(deltaX, deltaY);
	}

	public handleMouseWheel(event: WheelEvent, value: number): void
	{
		return;
	}

	public inputReceiverInit(): void
	{
		this.world.cameraOperator.setRadius(1.6, true);
		this.world.cameraOperator.followMode = false;
		this.world.updateControls([
			{ keys: ['W', 'A', 'S', 'D'], desc: 'Movement' },
			{ keys: ['Shift'], desc: 'Sprint / Throttle' },
			{ keys: ['Space'], desc: 'Jump / Brake' },
			{ keys: ['F', 'or', 'G'], desc: 'Enter / exit vehicle' },
			{ keys: ['Mouse'], desc: 'Look around' },
		]);
	}

	public inputReceiverUpdate(timeStep: number): void
	{
		const followedEntity = this.world.networkFollowTarget;
		if (followedEntity !== undefined)
		{
			const worldPos = new THREE.Vector3();
			followedEntity.getWorldPosition(worldPos);
			worldPos.y += 0.8;
			this.world.cameraOperator.target.copy(worldPos);
		}
	}

	public update(timeStep: number, unscaledTimeStep: number): void
	{
		this.inputReceiverUpdate(unscaledTimeStep);
	}
}
