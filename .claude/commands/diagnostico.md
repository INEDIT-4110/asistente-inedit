---
description: Verifica el estado REAL antes de tocar nada — git, ramas, Railway y variables. No asume nada de turnos anteriores.
allowed-tools: Bash(git *), Bash(railway *), Bash(gh *), Bash(node *)
---

# Diagnóstico — el estado real, ahora

Ejecuta esto **antes de tocar código** y cuando retomes trabajo tras una pausa. La regla: no reportar como presente el estado de hace varios turnos. Lo que no verificaste en esta sesión, no lo sabes.

Corre lo siguiente y **lee cada salida** antes de sacar conclusiones:

```bash
# 1 · Git: dónde estoy, qué hay sin guardar, qué falta subir
git rev-parse --abbrev-ref HEAD
git status -sb
git log --oneline -3
git log --oneline origin/main..HEAD

# 2 · Railway: enlace, servicios y salud
railway status

# 3 · Variables (SIN volcar secretos: solo nombre, si está definida y su longitud)
railway variables --json -s asistente-inedit | node -e "
let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const v=JSON.parse(s);
for(const k of ['ANTHROPIC_API_KEY','ANTHROPIC_MODEL','ANTHROPIC_MODEL_LOTE','DATABASE_URL','TEAM_PASSWORD','SESSION_SECRET','NODE_ENV']){
  const val=v[k]; if(val===undefined){console.log('  '+k.padEnd(22)+': *** FALTA ***');continue;}
  if(k==='DATABASE_URL'){const sr=/\\\$\{\{/.test(val);let d='definida';try{const u=new URL(val);d='resuelta · '+u.hostname+':'+u.port;}catch(e){}
    console.log('  '+k.padEnd(22)+': '+(sr?'SIN RESOLVER':d));continue;}
  console.log('  '+k.padEnd(22)+': '+(/KEY|PASSWORD|SECRET/.test(k)?('definida · '+String(val).length+' caracteres'):'\"'+val+'\"'));}});"

# 4 · Últimos logs del despliegue
railway logs --deployment --lines 20
```

## Cómo leerlo

- **`DATABASE_URL` "SIN RESOLVER"** significa que quedó el literal `${{Postgres.DATABASE_URL}}`: el servicio de base de datos no se llama `Postgres`. Avísalo, no lo adivines.
- **`Sleeping`** en los servicios es normal (modo Serverless), no un fallo. El arranque en frío tarda unos segundos.
- En los logs, `Base de datos lista` es la señal buena. `Postgres despertando… Reintento` también: es el arreglo funcionando, no un error.
- **Nunca imprimas secretos.** `railway variables` sin filtro y las banderas `--kv` / `--json` vuelcan los valores en crudo. Usa siempre el filtro de arriba.

Al terminar, di en una línea qué cambió respecto a lo último confirmado. Si nada cambió, dilo — es información válida.
