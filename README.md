# Mundo de Desenho das Irmãs

Uma aventura de desenho em giz de cera para duas irmãzinhas: Samanta e Chloe
andam tocando na tela pelos lugares pintados — o porto, a vilinha, o lago, a
floresta, a oficina e a casa na árvore — e fazem missãozinhas de desenho
juntas. Toque no retratinho de cada uma para escolher quem você comanda.

Jogue direto no navegador, de preferência com o celular deitado:
https://rodrigofresno.github.io/MUNDO-DE-DESENHO-DAS-IRMAS/

## Créditos e licenças

Versão de família, sem comércio, baseada em **"Our Drawing World"**, de
gandazgul e contribuidores (https://github.com/gandazgul/drawing-game),
com as personagens redesenhadas como a Samanta e a Chloe, textos e vozes
em português brasileiro.

- **Código:** MIT — ver [LICENSE](LICENSE).
- **Arte e áudio do projeto original:** Creative Commons
  Attribution-NonCommercial 4.0 (CC BY-NC 4.0) — ver
  [ASSET-LICENSE.md](ASSET-LICENSE.md). Atribuição sugerida:
  "Our Drawing World contributors — https://github.com/gandazgul/drawing-game
  — CC BY-NC 4.0", com as alterações indicadas acima.
- **Fonte Schoolbell:** licença própria em
  [LICENCA-FONTE-SCHOOLBELL.txt](LICENCA-FONTE-SCHOOLBELL.txt).
- Phaser, Caper e demais dependências mantêm suas próprias licenças.

## Sobre este pacote

Para caber no GitHub Pages por envio de texto, os arquivos binários
(imagens, vozes e fonte) vivem em base64 nos `dados-*.js`, baixados sob
demanda pelo `assets-resolver.js` e traduzidos para blob: URLs — o jogo
em si (`assets/game.js`) é o mesmo, sem alterações de lógica.
