# AI Handoff — Sketchbook

## 1. Objetivo deste documento

Este documento existe para permitir que agentes de IA e mantenedores humanos continuem o ciclo de vida deste software sem precisar reconstruir o contexto do zero.

Ele descreve:
- a arquitetura atual do projeto;
- os módulos principais;
- o fluxo de execução do runtime;
- como cenas, personagens, veículos e cenários funcionam;
- como o multiplayer LAN foi integrado;
- quais arquivos são críticos para futuras mudanças;
- limitações atuais, riscos e próximos passos recomendados.

O foco é **continuidade operacional e arquitetural**.

---

## 2. Resumo executivo

O projeto é um playground/game engine web em TypeScript, renderizado com **three.js** e simulado com **cannon.js**, orientado a:
- personagem em terceira pessoa;
- câmera orbit/follow;
- veículos dirigíveis;
- cenários carregados de arquivos `.glb` definidos em Blender.

A base original era **single-player**, com forte acoplamento entre:
- rendering;
- simulação física;
- input local;
- spawning de entidades;
- câmera;
- UI.

A extensão feita aqui introduziu um modo **multiplayer LAN** com este modelo:

- **Host autoritativo no navegador**:
  - o host roda o `World` completo;
  - física, simulação, estados de personagens e veículos acontecem só no host;
  - o host decide spawn, controle, ownership e snapshots.

- **Relay LAN Node/WebSocket**:
  - mantém salas;
  - registra host e clients;
  - encaminha `input_update` dos clients para o host;
  - encaminha `world_snapshot` do host para os clients;
  - não simula física.

- **Clients remotos**:
  - carregam a cena localmente;
  - não são autoritativos;
  - instanciam réplicas de personagens/veículos via snapshot;
  - enviam input e orientação de câmera para o host.

Este é um multiplayer de primeira iteração, funcional para LAN local, com **host authoritative simulation** e **replicação por snapshots**.

---

## 3. Stack técnica

### Linguagem
- TypeScript 3.9.x

### Renderização
- `three` 0.113.0
- `three-csm` 1.0.2

### Física
- `cannon`

### UI e utilitários
- `jquery`
- `sweetalert2`
- `lodash`
- `dat.gui`

### Build/runtime local
- `webpack` 4.46.0
- `webpack-cli` 3.3.12
- `webpack-dev-server` 3.11.2
- `ts-loader`

### Rede LAN
- `ws` 8.20.0

---

## 4. Estrutura do projeto

Raiz principal usada neste trabalho:
- `sketchbook-app/`

Arquivos e pastas relevantes:

- `index.html`
  - bootstrap do runtime no browser.
- `package.json`
  - scripts de build/dev/relay.
- `server/lan-server.js`
  - relay WebSocket para LAN.
- `src/ts/sketchbook.ts`
  - ponto de export do bundle.
- `src/ts/world/`
  - núcleo do mundo, cenários, paths, spawn points, oceano, céu.
- `src/ts/core/`
  - câmera, input, loading, UI, helpers centrais.
- `src/ts/characters/`
  - personagem, estados, IA, entrada em veículo.
- `src/ts/vehicles/`
  - base de veículos e implementações de carro, avião, helicóptero.
- `src/ts/network/`
  - camada de sessão, protocolo, snapshots, ownership, factory de réplicas.
- `src/ts/interfaces/`
  - interfaces estruturais compartilhadas.
- `src/ts/enums/`
  - enums de tipos de entidades, assentos e colisão.
- `build/assets/`
  - assets `.glb` carregados em runtime.

---

## 5. Como executar

## 5.1 Scripts principais
Arquivo: `package.json`

Scripts atuais:
- `npm run dev`
- `npm run build`
- `npm run lan-server`

### Observação importante sobre Node moderno
Como o projeto usa **webpack 4**, em Node 24+ o build/dev pode falhar com:
- `ERR_OSSL_EVP_UNSUPPORTED`

Use o workaround:

```bash
NODE_OPTIONS=--openssl-legacy-provider npm run dev
NODE_OPTIONS=--openssl-legacy-provider npm run build
```

### Relay LAN

```bash
npm run lan-server
```

Sobe:
- `ws://0.0.0.0:2567`

### Dev server web

```bash
NODE_OPTIONS=--openssl-legacy-provider npm run dev
```

O webpack dev server normalmente tenta `8080`, mas pode subir em outra porta se ela estiver ocupada.
Durante a validação deste trabalho ele subiu em `8081`.

### Build de produção

```bash
NODE_OPTIONS=--openssl-legacy-provider npm run build
```

---

## 5.2 Modos de boot no navegador
Arquivo: `index.html`
Arquivo: `src/ts/network/bootstrap.ts`

O bootstrap agora usa query string:

- `mode=single`
- `mode=host`
- `mode=client`

Exemplo:

```text
http://localhost:8081/?mode=single
http://localhost:8081/?mode=host&room=lan
http://localhost:8081/?mode=client&room=lan&server=ws://localhost:2567
```

Parâmetros:
- `scenePath`: caminho da cena principal (`build/assets/world.glb`)
- `mode`: `single | host | client`
- `roomId`: identificador lógico da sala
- `serverUrl`: URL WebSocket do relay

---

## 6. Entry points e bootstrap

## 6.1 `index.html`
Carrega o bundle e chama:
- `Sketchbook.bootstrapWorld(...)`

Esse arquivo passou a ser o comutador entre:
- single-player;
- host authoritative;
- client replica.

## 6.2 `src/ts/sketchbook.ts`
Exporta:
- `World`
- `bootstrapWorld`

## 6.3 `src/ts/network/bootstrap.ts`
Função central:
- `bootstrapWorld(options?: BootstrapOptions): World`

Comportamento:
- cria `World`;
- se `mode === 'host'`, cria `HostSession` e anexa ao mundo;
- se `mode === 'client'`, cria `ClientSession` e anexa ao mundo;
- se `single`, apenas retorna o mundo sem sessão de rede.

Detalhe importante:
- em `client`, `autoLaunchScenarios` é desligado para evitar que o client lance cenário localmente como se fosse autoridade.

---

## 7. Arquitetura geral do runtime

O centro do sistema é `src/ts/world/World.ts`.

`World` concentra:
- renderer;
- câmera;
- composer pós-processado;
- física cannon;
- arrays de entidades (`characters`, `vehicles`, `paths`, `scenarios`);
- `InputManager`;
- `CameraOperator`;
- GUI e HUD;
- loop de update/render;
- integração com multiplayer.

### Campos importantes adicionados para rede
Em `World`:
- `networkSession: NetworkSession`
- `entityRegistry: EntityRegistry`
- `networkRole: 'single' | 'host' | 'client'`
- `networkFollowTarget: THREE.Object3D`
- `autoLaunchScenarios: boolean`

### Ciclo de frame
Método: `World.render()`

Fluxo simplificado:
1. calcula `timeStep`;
2. chama `world.update(timeStep, unscaledTimeStep)`;
3. mede tempos;
4. renderiza cena.

Método: `World.update()`

Fluxo:
1. `networkSession?.beforeWorldUpdate(...)`
2. `updatePhysics(...)`
3. atualiza todos `updatables`
4. `networkSession?.afterWorldUpdate(...)`
5. aplica interpolação de time scale

### Integração de rede
A rede não substitui o loop do jogo.
Ela injeta comportamento em dois ganchos:
- antes da atualização do mundo;
- depois da atualização do mundo.

Essa foi a escolha arquitetural central para preservar o gameplay existente.

---

## 8. Sistema de entidades do mundo

## 8.1 Interface base
Arquivo: `src/ts/interfaces/IWorldEntity.ts`

Além do contrato original, agora as entidades podem ter:
- `networkId?: string`
- `networkMode?: 'authority' | 'replica'`
- `networkOwnerId?: string | null`

Isso permite que personagens e veículos participem do ciclo de replicação sem reescrever toda a árvore de classes.

## 8.2 Registro de entidades
Arquivo: `src/ts/network/EntityRegistry.ts`

Responsabilidade:
- mapear `networkId -> entidade em memória`

Usado principalmente por:
- `HostSession` para registro de entidades autoritativas;
- `ClientSession` para localizar réplicas ao aplicar snapshots.

---

## 9. Sistema de input e câmera

## 9.1 `InputManager`
Arquivo: `src/ts/core/InputManager.ts`

Responsabilidade original:
- capturar mouse, teclado e wheel;
- encaminhar ao `inputReceiver` atual.

Responsabilidade nova:
- encaminhar os mesmos eventos também para `world.networkSession`, quando existir.

Exemplos de forwarding:
- `handleKeyboardEvent`
- `handleMouseMove`
- `handleMouseButton`
- `handleMouseWheel`

Importância arquitetural:
- preserva o fluxo local original;
- permite que clients emitam input de rede sem desmontar o sistema de controle atual.

## 9.2 `CameraOperator`
Arquivo: `src/ts/core/CameraOperator.ts`

Responsabilidades:
- mover/rotacionar a câmera;
- manter alvo (`target`);
- gerenciar `theta`, `phi`, `radius`;
- operar modo free camera;
- servir como `IInputReceiver`.

Essa classe continua sendo a base da experiência visual tanto no single-player quanto no multiplayer.

## 9.3 `NetworkClientController`
Arquivo: `src/ts/network/NetworkClientController.ts`

Criado especificamente para o modo `client`.

Funções:
- mantém a câmera local utilizável mesmo sem autoridade local sobre o mundo;
- segue `world.networkFollowTarget`;
- aplica rotação local da câmera com mouse;
- atualiza a HUD de controles.

Detalhe importante:
- o alvo da câmera é ajustado com um offset vertical (`+0.8`) para não mirar nos pés do personagem.

---

## 10. Carregamento de cena, cenários e spawn

## 10.1 `World.loadScene()`
Arquivo: `src/ts/world/World.ts`

Ao carregar a GLB do mundo, o código percorre a cena e lê `userData` dos objetos.

Interpretações principais:
- `physics`
- `path`
- `scenario`
- materiais especiais como oceano

### `userData` é o contrato implícito com Blender
Grande parte do sistema de runtime depende de anotações em `userData` na cena exportada.
Esse é um ponto crítico para manutenção.

## 10.2 `Scenario`
Arquivo: `src/ts/world/Scenario.ts`

Responsável por:
- ler um nó raiz de cenário;
- extrair metadata do cenário;
- localizar spawn points;
- registrar botão de launch no GUI;
- ao lançar, disparar todos os `spawnPoints`.

Metadados relevantes de `userData`:
- `name`
- `default`
- `spawn_always`
- `invisible`
- `desc_title`
- `desc_content`
- `camera_angle`

## 10.3 `CharacterSpawnPoint`
Arquivo: `src/ts/world/CharacterSpawnPoint.ts`

Fluxo atual:
- carrega `build/assets/boxman.glb`;
- cria `Character`;
- posiciona/orienta;
- adiciona ao mundo;
- chama `takeControl()`.

Observação importante:
- esse comportamento ainda é pensado para fluxo local original;
- no modo multiplayer host/client, o bootstrap evita que clients auto-lancem cenário, de forma que esse spawn point não toma controle no client remoto.

## 10.4 `VehicleSpawnPoint`
Arquivo: `src/ts/world/VehicleSpawnPoint.ts`

Responsável por:
- instanciar veículo (`Car`, `Airplane`, `Helicopter`);
- posicionar no mundo;
- opcionalmente criar motorista jogador ou IA;
- opcionalmente iniciar AI `FollowPath`.

Ainda preserva bastante do fluxo single-player/local original.

---

## 11. Personagens

Arquivo principal: `src/ts/characters/Character.ts`

A classe `Character` é um dos núcleos mais sensíveis do projeto.

### Responsabilidades principais
- representar o personagem no mundo gráfico;
- encapsular o capsule collider;
- gerenciar estados de movimento;
- gerenciar input local;
- calcular movimento relativo à câmera;
- lidar com animações;
- entrar/sair/trocar assento em veículos;
- servir de ponte entre player e veículo controlado.

### Subcomponentes principais usados internamente
- `CapsuleCollider`
- `VectorSpringSimulator`
- `RelativeSpringSimulator`
- estados em `character_states/*`
- `VehicleEntryInstance`
- `ClosestObjectFinder`

### Ações do personagem
Bindings padrão:
- `W/A/S/D`
- `Shift`
- `Space`
- `E`
- `F`
- `G`
- `X`
- `Mouse0`
- `Mouse1`

### Movimento
O movimento depende fortemente de:
- `viewVector`
- `getLocalMovementDirection()`
- `getCameraRelativeMovementVector()`
- `setCameraRelativeOrientationTarget()`

Esse detalhe é fundamental para o multiplayer:
- não basta replicar teclas;
- é preciso mandar orientação relativa de câmera para o host.

### Estados
O sistema de estados existe em:
- `src/ts/characters/character_states/`
- `src/ts/characters/character_states/vehicles/`

Exemplos:
- `Idle`
- `Walk`
- `Sprint`
- `Falling`
- `Driving`
- `EnteringVehicle`
- `ExitingVehicle`
- `SwitchingSeats`

Esse sistema continua sendo reutilizado no multiplayer; o objetivo foi não reimplementar gameplay duplicado.

### Multiplayer — campos adicionados
- `networkId`
- `networkMode`
- `networkOwnerId`
- `currentAnimation`
- `isRemoteViewDriven`
- `skipLocalInput`
- `skipLocalViewUpdate`

### Multiplayer — integrações importantes
- `takeControl()` chama `world.networkSession?.onCharacterTakeControl(this)`
- `startControllingVehicle(...)` chama `onCharacterStartControlling(...)`
- `stopControllingVehicle()` chama `onCharacterStopControlling(...)`
- `setAnimation(...)` registra `currentAnimation`

Isso permite ao host:
- rastrear ownership;
- saber qual entidade o player está controlando;
- serializar animação atual em snapshots.

---

## 12. Veículos

Arquivo principal: `src/ts/vehicles/Vehicle.ts`

### Responsabilidades principais
- corpo físico do chassi;
- `CANNON.RaycastVehicle`;
- rodas e transform das rodas;
- assentos e conexões entre assentos;
- câmera do veículo;
- primeira pessoa/terceira pessoa;
- resposta a input enquanto controlado.

### Subclasses concretas
- `Car`
- `Airplane`
- `Helicopter`

### Dados lidos do GLTF
`readVehicleData(gltf)` percorre a cena e procura `userData.data` como:
- `seat`
- `camera`
- `wheel`
- `collision`
- `navmesh`

Esse contrato com o asset é essencial.

### Multiplayer — campos adicionados
- `networkId`
- `networkMode`
- `networkOwnerId`
- `replicaWheelStates`

### Multiplayer — comportamento de réplica
Se `networkMode === 'replica'`:
- o veículo não puxa posição/quaternion do corpo físico local;
- a posição/quaternion vêm do snapshot;
- as rodas usam `replicaWheelStates` em vez de recalcular via raycast local.

Essa foi uma mudança necessária para exibir veículos remotos sem simular direção localmente.

---

## 13. Multiplayer LAN — visão arquitetural

A pasta central é:
- `src/ts/network/`

Arquivos principais:
- `NetworkSession.ts`
- `HostSession.ts`
- `ClientSession.ts`
- `NetworkTypes.ts`
- `protocol.ts`
- `EntityRegistry.ts`
- `RemotePlayerInputState.ts`
- `NetworkEntityFactory.ts`
- `NetworkClientController.ts`
- `bootstrap.ts`

### Filosofia da integração
A solução NÃO tenta mover a física para um servidor headless.

Em vez disso:
- o navegador host é a autoridade;
- o relay Node apenas encaminha mensagens;
- clients são visualizadores interativos com envio de input.

Essa decisão reduz reescrita e preserva a lógica já madura de:
- `World`
- `Character`
- `Vehicle`
- estados
- cenários

---

## 14. Contrato de rede

## 14.1 Tipos
Arquivo: `src/ts/network/NetworkTypes.ts`

Tipos principais:
- `NetworkMode = 'authority' | 'replica'`
- `NetworkEntityKind = 'character' | 'car' | 'airplane' | 'helicopter'`
- `Vector3State`
- `QuaternionState`
- `WheelState`
- `CharacterSnapshot`
- `VehicleSnapshot`
- `EntitySnapshot`
- `PlayerControlState`
- `RemoteInputState`

### `RemoteInputState`
Contém:
- `pressedCodes: string[]`
- `lookVector: Vector3State`

Esse é o mínimo necessário para o host reconstruir movimento relativo à câmera.

## 14.2 Mensagens do protocolo
Arquivo: `src/ts/network/protocol.ts`

Mensagens atuais:
- `join_room`
- `assign_player`
- `peer_joined`
- `peer_left`
- `input_update`
- `world_snapshot`
- `host_unavailable`
- `host_exists`

### Fluxo resumido
1. host/client conectam ao relay;
2. enviam `join_room`;
3. relay responde com `assign_player`;
4. quando um client entra, o host recebe `peer_joined`;
5. client envia `input_update` periodicamente;
6. host simula e envia `world_snapshot`;
7. relay retransmite snapshot para clients.

---

## 15. `HostSession` — autoridade

Arquivo: `src/ts/network/HostSession.ts`

### Responsabilidades
- conectar ao relay como host;
- receber `playerId` local do host;
- detectar entrada/saída de peers;
- spawnar personagens remotos;
- armazenar input remoto por player;
- injetar input remoto nas entidades autoritativas;
- gerar snapshots do mundo;
- transmitir snapshots aos clients.

### Estruturas internas importantes
- `remoteInputs[playerId]`
- `playerCharacters[playerId]`
- `playerControlledEntities[playerId]`
- `entityIdCounter`

### Hook `beforeWorldUpdate(...)`
Para cada player remoto:
- encontra o `Character` autoritativo correspondente;
- aplica `lookVector` ao personagem;
- se o personagem estiver controlando veículo, aplica input no veículo;
- senão aplica input no personagem.

Essa é a costura principal entre rede e gameplay já existente.

### Hook `afterWorldUpdate(...)`
A cada ~15 Hz:
- coleta snapshot de personagens;
- coleta snapshot de veículos;
- coleta estado de ownership por player;
- envia `world_snapshot`.

### Spawning remoto
Quando chega `peer_joined`:
- o host cria um `Character` autoritativo para esse peer;
- posiciona próximo à base de spawn do host/local;
- dá `networkOwnerId = playerId` do peer;
- adiciona ao mundo.

### Ownership e controle
- `onCharacterTakeControl(...)` registra o personagem base do player.
- `onCharacterStartControlling(...)` troca ownership efetiva para o veículo controlado.
- `onCharacterStopControlling(...)` devolve ownership efetiva ao personagem.

### Snapshot de personagem
Inclui:
- `networkId`
- `networkOwnerId`
- posição
- quaternion
- orientação
- animação
- veículo/assento ocupado

### Snapshot de veículo
Inclui:
- tipo (`car`, `airplane`, `helicopter`)
- posição
- quaternion
- rodas
- `controllingCharacterId`

---

## 16. `ClientSession` — réplica

Arquivo: `src/ts/network/ClientSession.ts`

### Responsabilidades
- conectar ao relay como client;
- receber `playerId` local;
- enviar input do jogador local;
- manter `pressedCodes`;
- criar entidades réplica sob demanda;
- aplicar snapshots do host;
- definir `networkFollowTarget` para a câmera local.

### Estratégia de réplica
O client NÃO controla simulação compartilhada.

Ele:
- carrega o mesmo cenário localmente;
- cria réplicas de `Character` e `Vehicle` quando aparecem nos snapshots;
- atualiza visualmente essas entidades.

### Correção crítica implementada
Para evitar a sensação de “respawn no lugar errado” no client:
- o client agora mantém `latestSnapshots` por `networkId`;
- quando uma entidade é criada, o snapshot mais recente é aplicado imediatamente;
- o alvo local da câmera (`networkFollowTarget`) é ajustado assim que a entidade do próprio player existir;
- `replica` não executa respawn local em `World.updatePhysics()`.

### Frequência de envio de input
A cada ~20 Hz:
- monta `RemoteInputState`;
- serializa;
- se mudou desde o último envio, manda `input_update`.

### `createInputState()`
Gera:
- `pressedCodes`
- `lookVector`

O `lookVector` é calculado como:
- vetor entre o alvo controlado localmente e a câmera local.

### Aplicação de snapshots
- personagens: `setPosition`, `quaternion`, `orientation`, `animation`
- veículos: `position`, `quaternion`, `replicaWheelStates`

---

## 17. `NetworkEntityFactory`

Arquivo: `src/ts/network/NetworkEntityFactory.ts`

Responsável por recriar entidades no client a partir dos assets originais.

Métodos principais:
- `createCharacter()`
- `createVehicle(kind)`

Mapeia tipos de rede para assets:
- `character -> build/assets/boxman.glb`
- `car -> build/assets/car.glb`
- `airplane -> build/assets/airplane.glb`
- `helicopter -> build/assets/heli.glb`

Essa decisão evita replicação puramente geométrica manual e reaproveita os mesmos prefabs do runtime local.

---

## 18. Relay LAN Node

Arquivo: `server/lan-server.js`

### Responsabilidades
- abrir servidor WebSocket em `0.0.0.0:2567`;
- manter salas em memória;
- garantir um host por sala;
- gerar `playerId` incremental;
- encaminhar mensagens entre host e clients.

### Estrutura de sala
Cada sala contém:
- `host`
- `clients: Map<playerId, socket>`

### Regras atuais
- só pode haver um host por sala;
- se outro host tentar entrar, recebe `host_exists`;
- se client entrar sem host, recebe `host_unavailable`;
- `input_update` de client vai só para o host;
- `world_snapshot` do host é broadcast para clients.

### Importante
O relay:
- não faz física;
- não persiste estado;
- não reconstrói o mundo;
- é apenas coordenação e transporte.

---

## 19. Modo single-player vs multiplayer

### Single-player
- usa o fluxo original;
- cenários auto-lançam;
- spawn points chamam `takeControl()` localmente;
- tudo é autoritativo no próprio browser.

### Host
- host também é um browser jogável;
- roda `World` completo;
- controla seu personagem local normalmente;
- cria personagens remotos para cada peer;
- publica snapshots.

### Client
- não auto-lança cenário;
- não cria jogador local via spawn points tradicionais;
- espera snapshots do host;
- segue a entidade que o host associar ao seu `playerId`.

---

## 20. Arquivos mais críticos para manutenção futura

## 20.1 Núcleo do mundo
- `src/ts/world/World.ts`

Qualquer mudança em:
- loop;
- atualização física;
- lifecycle de entidades;
- integração entre câmera/input/UI/rede

vai passar por aqui.

## 20.2 Input e câmera
- `src/ts/core/InputManager.ts`
- `src/ts/core/CameraOperator.ts`
- `src/ts/network/NetworkClientController.ts`

Esses arquivos controlam a experiência jogável do client e do host.

## 20.3 Gameplay do personagem
- `src/ts/characters/Character.ts`
- `src/ts/characters/character_states/*`
- `src/ts/characters/character_states/vehicles/*`

Se o multiplayer parecer “errado”, frequentemente a causa estará aqui.

## 20.4 Gameplay de veículos
- `src/ts/vehicles/Vehicle.ts`
- `src/ts/vehicles/Car.ts`
- `src/ts/vehicles/Airplane.ts`
- `src/ts/vehicles/Helicopter.ts`
- `src/ts/vehicles/VehicleSeat.ts`

## 20.5 Camada de rede
- `src/ts/network/HostSession.ts`
- `src/ts/network/ClientSession.ts`
- `src/ts/network/NetworkTypes.ts`
- `src/ts/network/protocol.ts`
- `src/ts/network/NetworkEntityFactory.ts`
- `server/lan-server.js`

---

## 21. Limitações atuais do multiplayer

Este multiplayer funciona, mas ainda é uma primeira base. Limitações atuais incluem:

### 21.1 Sem prediction/reconciliation real
- clients não fazem client-side prediction sofisticada;
- a experiência depende de snapshots do host;
- em LAN isso é aceitável, mas internet/wifi ruim exigirá evolução.

### 21.2 Sem persistência de estado no relay
- o relay é stateless em relação ao mundo;
- se o host cai, a sala perde a autoridade.

### 21.3 Sem reconexão robusta
- `host_unavailable` existe como mensagem, mas a UX e a recuperação ainda são mínimas.

### 21.4 Spawn ainda baseado no legado single-player
- `CharacterSpawnPoint` e `VehicleSpawnPoint` ainda carregam decisões locais antigas (`takeControl()` local, etc.);
- o bootstrap atual contorna isso por modo, mas a arquitetura ideal futura é separar completamente “spawnar entidade” de “dar controle local”.

### 21.5 Assentos/eventos discretos ainda podem evoluir
- snapshots já carregam referências de assento/veículo;
- mas uma arquitetura mais robusta pode separar eventos discretos de snapshot contínuo.

### 21.6 Sem compressão/delta de snapshots
- snapshots ainda são JSON relativamente verbosos.

---

## 22. Próximos passos recomendados

## 22.1 Refatorar spawn authority
Objetivo:
- separar criação de entidade de atribuição de controle.

Recomendação:
- introduzir métodos explícitos em `World` ou módulo novo, como:
  - `spawnCharacter(...)`
  - `spawnVehicle(...)`
- `CharacterSpawnPoint` e `VehicleSpawnPoint` deixariam de chamar `takeControl()` diretamente.

## 22.2 Eventos discretos de gameplay em rede
Adicionar mensagens/eventos separados para:
- entrar em veículo;
- sair de veículo;
- trocar assento;
- restart de cenário;
- respawns autoritativos.

## 22.3 Melhorar snapshots
Adicionar mais dados, se necessário:
- velocidade linear/angular;
- estado de porta;
- estado interno de aeronaves;
- flags de animação mais explícitas.

## 22.4 Interpolação temporal no client
Hoje o client aplica snapshots diretamente.
Evolução natural:
- manter buffer curto;
- interpolar entre timestamps;
- reduzir snapping visual.

## 22.5 Ownership de cenário e respawn explícitos
Hoje o host manda estado final via snapshot.
Uma evolução é o host emitir eventos explícitos para:
- respawn de player;
- teleporte;
- reset de veículo.

## 22.6 Melhorar documentação dos contratos Blender -> runtime
Grande parte da engine depende de `userData` em nós GLTF.
Isso merece documentação separada no futuro.

---

## 23. Procedimento recomendado para agentes de IA

Quando um agente for continuar este projeto, siga esta ordem:

### Para entender rapidamente o sistema
1. ler `index.html`
2. ler `src/ts/network/bootstrap.ts`
3. ler `src/ts/world/World.ts`
4. ler `src/ts/core/InputManager.ts`
5. ler `src/ts/characters/Character.ts`
6. ler `src/ts/vehicles/Vehicle.ts`
7. ler `src/ts/network/HostSession.ts`
8. ler `src/ts/network/ClientSession.ts`
9. ler `server/lan-server.js`

### Para mudar gameplay local
focar em:
- `Character.ts`
- estados de personagem
- `Vehicle.ts` e subclasses
- `Scenario.ts` / spawn points

### Para mudar multiplayer
focar em:
- `NetworkTypes.ts`
- `protocol.ts`
- `HostSession.ts`
- `ClientSession.ts`
- `World.ts`
- `InputManager.ts`

### Para validar mudanças
1. rodar build:

```bash
NODE_OPTIONS=--openssl-legacy-provider npm run build
```

2. rodar relay:

```bash
npm run lan-server
```

3. rodar dev server:

```bash
NODE_OPTIONS=--openssl-legacy-provider npm run dev
```

4. testar:
- `?mode=host&room=lan`
- `?mode=client&room=lan&server=ws://HOST:2567`

### Smoke test mínimo esperado
- client recebe `assign_player`;
- host recebe `peer_joined`;
- host cria personagem remoto;
- client recebe snapshot contendo o próprio personagem;
- câmera do client segue o personagem certo;
- movimento do client aparece corretamente no host;
- host replica snapshots de volta ao client.

---

## 24. Pitfalls conhecidos

### 24.1 Porta do webpack dev server
O README original menciona `8080`, mas o dev server pode subir em outra porta se necessário.
Não assuma a porta sem checar o log.

### 24.2 Node moderno + webpack 4
Sempre lembrar do `NODE_OPTIONS=--openssl-legacy-provider` se estiver em Node recente.

### 24.3 `replica` não pode executar autoridade local
Se surgir bug de respawn, câmera ou snapping estranho, checar primeiro se alguma lógica autoritativa está sendo executada indevidamente no client.

### 24.4 GLTF userData é parte da engine
Quebrar convenções de `userData` no asset pode quebrar spawn, colisão, câmera, rodas, assentos e cenários sem erro de compilação.

### 24.5 `networkId` é o eixo de tudo
Se snapshots não aplicam ou ownership falha, quase sempre é problema em:
- geração de `networkId`;
- registro no `EntityRegistry`;
- timing de criação da réplica;
- associação `playerId -> controlledEntityId`.

---

## 25. Estado atual do projeto após esta iteração

Situação atual:
- build compila;
- relay LAN sobe e funciona;
- host/client conectam por sala;
- host é autoritativo;
- client envia input com orientação de câmera;
- personagens replicam por snapshot;
- veículos replicam posição/chassi/rodas por snapshot;
- follow local do client foi corrigido para não parecer respawnado no lugar errado;
- entidades `replica` não fazem respawn local indevido.

Em termos práticos, o projeto está em um ponto bom para:
- manutenção incremental;
- correções de UX de multiplayer;
- expansão do protocolo;
- refinamento visual e físico;
- futura separação mais limpa entre spawn legacy e spawn de rede.

---

## 26. Arquivos-chave resumidos

### Core engine
- `src/ts/world/World.ts`
- `src/ts/core/InputManager.ts`
- `src/ts/core/CameraOperator.ts`
- `src/ts/core/LoadingManager.ts`

### Characters
- `src/ts/characters/Character.ts`
- `src/ts/characters/character_states/*`
- `src/ts/characters/character_states/vehicles/*`

### Vehicles
- `src/ts/vehicles/Vehicle.ts`
- `src/ts/vehicles/Car.ts`
- `src/ts/vehicles/Airplane.ts`
- `src/ts/vehicles/Helicopter.ts`
- `src/ts/vehicles/VehicleSeat.ts`

### World/scenarios
- `src/ts/world/Scenario.ts`
- `src/ts/world/CharacterSpawnPoint.ts`
- `src/ts/world/VehicleSpawnPoint.ts`
- `src/ts/world/Path.ts`

### Multiplayer
- `src/ts/network/bootstrap.ts`
- `src/ts/network/NetworkSession.ts`
- `src/ts/network/HostSession.ts`
- `src/ts/network/ClientSession.ts`
- `src/ts/network/NetworkTypes.ts`
- `src/ts/network/protocol.ts`
- `src/ts/network/EntityRegistry.ts`
- `src/ts/network/NetworkEntityFactory.ts`
- `src/ts/network/NetworkClientController.ts`
- `server/lan-server.js`

---

## 27. Conclusão

A base atual do Sketchbook continua sendo um runtime de gameplay local renderizado no browser, mas agora com uma camada de multiplayer LAN funcional baseada em:
- host autoritativo no navegador;
- relay WebSocket simples em Node;
- snapshots para replicação;
- ownership por entidade;
- input remoto com vetor de câmera.

A maior força desta arquitetura é que ela reutiliza quase todo o gameplay existente.
A maior dívida técnica restante é separar melhor o legado single-player dos fluxos explícitos de spawning e eventos de rede.

Se um agente novo entrar neste projeto, deve tratar este documento como o mapa principal de continuidade e usar os arquivos listados acima como trilha de leitura inicial.
