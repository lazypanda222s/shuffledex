# ShuffleDex — novo

Site estático: `index.html`, `style.css`, `app.js` e os dados em `data/`.
Suba a pasta inteira para qualquer hospedagem (GitHub Pages, Netlify, Vercel, ou onde está hoje).
Não abra o `index.html` direto do disco: o navegador bloqueia a leitura dos JSON. Use um servidor (`python -m http.server`).

## Rocket semanal

Fica em `data/rockets.json`, na lista `weekly`. A página mostra sozinha a entrada mais recente cuja data `since` já passou,
e conta 7 dias até a próxima troca. Dá para cadastrar várias semanas de uma vez, inclusive futuras:

```json
"weekly": [
  {"since": "2026-12-14", "label": "Norte de Viridian", "note": "Península à esquerda, no lago ao norte de Viridian."},
  {"since": "2026-12-21", "label": "Próximo local", "note": "Descrição de onde fica."}
]
```

Se a semana virar sem um local novo cadastrado, o card fica amarelo com o aviso "Esconderijo pode ter mudado" e um link para conferir.

## Outros dados

Cada seção lê um arquivo de `data/` (por exemplo `DATABASE.json` para itens, NPCs, quests e tasks; `GEO_DB.json` para hunts).
Edite o JSON e publique de novo: não precisa mexer no código.
