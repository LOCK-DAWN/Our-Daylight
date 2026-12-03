# Our Daylight ✦

Álbum digital romântico: slideshow cinematográfico, música, frases e mensagens por foto, com painel administrativo protegido por senha.

## Rodar no seu computador (VS Code)

Requer [Node.js 18+](https://nodejs.org).

```bash
npm install
cp .env.example .env      # edite e defina ADMIN_PASSWORD e SESSION_SECRET
npm start
```

Abra http://localhost:3000. Clique em **✦ admin** (canto inferior direito da tela de abertura), entre com a senha e use o painel para enviar fotos (ou pastas inteiras), escrever mensagens, enviar a música e ajustar tudo.

Tudo fica salvo em `data/` (banco `daylight.db` + pasta `uploads/`). Faça backup dessa pasta.

## Colocar no ar

O site precisa de um **disco persistente**, senão as fotos somem a cada deploy. Opções: Render (plano pago com Disk), Railway (Volume), Fly.io (Volume) ou um VPS.

Exemplo no **Render**:
1. Suba o projeto para um repositório no GitHub (`.env` e `data/` já estão no `.gitignore`).
2. New → Web Service → escolha o repositório. Build: `npm install`. Start: `npm start`.
3. Em *Disks*, adicione um disco montado em `/var/data`.
4. Em *Environment*, defina: `ADMIN_PASSWORD`, `SESSION_SECRET` (texto longo aleatório) e `DATA_DIR=/var/data`.
5. Depois do deploy, compartilhe a URL `https://seu-site.onrender.com`. Só você consegue editar, mas qualquer pessoa com o link vê o álbum. Use o HTTPS fornecido pela hospedagem.

## Sobre a música
Envie pelo painel um arquivo de áudio que você tenha direito de usar (por exemplo, comprado por você). O projeto não inclui músicas.

## Estrutura
- `server.js` — API, login, banco SQLite e uploads
- `public/index.html` — site e painel administrativo

## Publicar no GitHub Pages (site estático)

O Pages não roda servidor, então o painel continua **só no seu computador**. O fluxo é:
1. `npm start`, edite tudo em http://localhost:3000 (admin ✦).
2. Pare o servidor e rode `npm run export`: isso cria a pasta `docs/` com o site pronto (fotos ocultas ficam de fora).
3. `git add . && git commit -m "atualiza" && git push`
4. No GitHub: Settings → Pages → Source: *Deploy from a branch* → Branch `main`, pasta `/docs`.

Cuidados: o Pages gratuito exige repositório **público** (as fotos ficam acessíveis a quem achar o repositório); limite de ~1 GB no site e 100 MB por arquivo. Para mudar algo, repita os passos 1 a 3.
