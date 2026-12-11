# Fronteira Zero — Operação Vanguarda

Protótipo web estático de FPS 3D em primeira pessoa, em português, inspirado no gênero de combate tático por equipes. O jogador controla um operador da FZ Alfa na arena original Doca 07, enfrenta bots do esquadrão Bravo, alterna entre rifle e pistola e tenta chegar a 15 eliminações antes do fim da rodada.

## Executar localmente

Sirva a pasta `public` com qualquer servidor HTTP estático, por exemplo:

```bash
python3 -m http.server 8889 --directory public
```

Abra `http://localhost:8889`. O Three.js é carregado do jsDelivr; portanto, o primeiro carregamento precisa de conexão à internet. No desktop, use WASD, mouse, clique esquerdo, R, 1/2 e Shift. Em telas touch, arraste a arena para mirar e use os controles na tela.

## Netlify

A configuração publica diretamente a pasta `public`, sem etapa de build. Os arquivos são estáticos; esta versão é local contra bots e não implementa PvP online, salas ou matchmaking. Multiplayer real exigiria um serviço de rede/backend separado.

Os modelos, a arena e a interface são gerados para este protótipo. O projeto não usa mapas, logotipos ou arquivos de CrossFire.
