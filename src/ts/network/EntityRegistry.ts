import { NetworkEntity } from './NetworkTypes';

export class EntityRegistry
{
	private entities: { [networkId: string]: NetworkEntity } = {};

	public register(entity: NetworkEntity): void
	{
		if (entity.networkId !== undefined)
		{
			this.entities[entity.networkId] = entity;
		}
	}

	public unregister(networkId: string): void
	{
		delete this.entities[networkId];
	}

	public get(networkId: string): NetworkEntity
	{
		return this.entities[networkId];
	}

	public has(networkId: string): boolean
	{
		return this.entities[networkId] !== undefined;
	}

	public allIds(): string[]
	{
		return Object.keys(this.entities);
	}
}
