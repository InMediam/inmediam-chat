# Contribuindo para o `@inmediam/chat`

Este documento explica o caminho de uma mudança até o npm — do ambiente local
ao merge do PR e à publicação.

## Índice

- [Configurando localmente](#configurando-localmente)
- [Estratégia de branches](#estratégia-de-branches)
- [Escrevendo um changeset](#escrevendo-um-changeset)
- [Abrindo um Pull Request](#abrindo-um-pull-request)
- [Testando uma versão de teste](#testando-uma-versão-de-teste)
- [Processo de release](#processo-de-release)
- [Convenções de commit](#convenções-de-commit)

---

## Configurando localmente

**Requisitos:** Node.js 24 (o `.mise.toml` fixa a versão).

```bash
git clone git@github.com:InMediam/inmediam-chat.git
cd inmediam-chat
npm install
```

Antes de abrir um PR, rode:

```bash
npm run tsc
npm run lint
npm run test:run
```

O pacote publica **código-fonte** (não há etapa de build), então o que está em
`src/` é exatamente o que vai para o npm.

---

## Estratégia de branches

Sempre crie uma branch a partir da `main` atualizada:

```bash
git checkout main
git pull origin main
git checkout -b feat/minha-mudanca
```

| Prefixo | Use para |
|---------|----------|
| `feat/` | Novas funcionalidades |
| `fix/` | Correções de bugs |
| `refactor/` | Refatoração sem mudança de comportamento |
| `docs/` | Mudanças apenas de documentação |
| `chore/` | Manutenção, dependências, config |

---

## Escrevendo um changeset

Todo PR que altera o pacote publicado deve incluir um changeset: um arquivo
curto que descreve o que mudou e qual bump de versão ele exige. É dele que saem
a nova versão e a entrada no `CHANGELOG.md`.

```bash
npm run changeset
```

1. **Selecione o pacote** — `@inmediam/chat`
2. **Escolha o tipo de bump:**
   - `patch` — correções de bug, ajustes internos sem mudança visível na API
   - `minor` — nova funcionalidade retrocompatível (novo campo opcional no
     `ChatAdapter`, novo export, nova capability)
   - `major` — mudança que quebra quem consome (campo obrigatório novo ou
     removido no `ChatAdapter`, export renomeado, peer dependency com major
     novo)
3. **Escreva o resumo** — ele vai literalmente para o `CHANGELOG.md`. Escreva
   da perspectiva de quem consome o pacote e, se for breaking, diga o que
   precisa mudar no app.

Commite o arquivo gerado em `.changeset/` junto com as suas mudanças.

> PRs sem changeset não geram release. Tudo bem para `docs/` e `chore/`, mas é
> obrigatório para qualquer mudança em `src/`.

> Enquanto o pacote estiver em `0.x`, o changesets trata `major` como
> `0.x → 1.0.0`. Para uma mudança breaking que ainda deva ficar em `0.x`, use
> `minor`.

---

## Abrindo um Pull Request

1. Faça push da branch e abra o PR contra a `main`.
2. Garanta que o changeset (`.changeset/*.md`) está no diff.
3. **O repositório é público.** Revise o diff com a régua da seção
   [Escopo](README.md#escopo--o-que-não-entra-aqui) do README antes de pedir
   review — o que for mergeado vai para o npm.
4. Precisa testar a mudança num front antes da aprovação? Publique uma
   [versão de teste](#testando-uma-versão-de-teste).

---

## Testando uma versão de teste

O merge na `main` publica na `latest` (veja [Processo de release](#processo-de-release)). Para testar a mudança num front **antes** disso, publique uma versão de teste do PR no npm. Nada é publicado sem pedido, então um PR ainda em andamento fica quieto.

**Para pedir uma versão de teste, adicione o label `preview` ao PR.** O workflow **Preview** (`.github/workflows/preview.yml`) então:

1. Monta o PR **mergeado com a branch base**, ou seja, o que entraria depois do merge
2. Aplica os changesets pendentes como uma versão de teste numerada por PR: `0.5.0-preview-11.1`, depois `0.5.0-preview-11.2` no push seguinte, e assim por diante
3. Publica no npm na dist-tag **`preview-<número do PR>`**, nunca na `latest`
4. Comenta no PR a versão publicada e como instalar

Enquanto o label estiver no PR, cada push publica uma nova versão de teste. Para usar num front:

```bash
npm i @inmediam/chat@preview-11            # última versão de teste do PR #11 (rode de novo após novos pushes)
npm i @inmediam/chat@0.5.0-preview-11.2   # uma versão de teste específica
npm i @inmediam/chat@latest                # volta para a versão publicada
```

Nunca leve uma versão de teste para a branch de produção de um projeto.

**Tirar o label, mergear ou fechar o PR remove a tag `preview-<número>`.** As versões de teste continuam no registry, mas só são instaladas pelo número exato.

> - Sem changeset no PR, o workflow comenta que não há nada a publicar. Rode `npm run changeset`, faça push e a versão sai em seguida.
> - PR com conflito não dispara o workflow (limitação do GitHub). Resolva o conflito e faça push.
> - Uma varredura diária remove as tags de PRs fechados que tenham escapado (por exemplo, fechados com conflito). Também dá para rodá-la à mão na aba Actions (**Preview → Run workflow**).
> - **PRs empilhados funcionam.** Para `main` ← `branch_1` ← `branch_2`, a versão de teste do PR da `branch_2` é a `branch_2` mergeada na `branch_1`: a pilha inteira.
> - PRs de fork nunca geram versão de teste: o workflow só publica branches deste repositório.
> - O comentário do PR guarda o contador numa linha oculta `preview-count`. Não edite.

---

## Processo de release

**O merge de um PR com changeset na `main` publica a versão.** O workflow `Release`
(`.github/workflows/release.yml`) então:

1. Roda `tsc`, `lint` e `test:run`
2. Roda `npm run version-packages`: consome os changesets pendentes, sobe a versão
   no `package.json`, atualiza o `CHANGELOG.md` e sincroniza o `package-lock.json`
3. Commita isso como **`chore: version packages`** direto na `main` (dê
   `git pull` na `main` antes da próxima branch)
4. Publica na `latest` via **Trusted Publishing (OIDC)**, com provenance e sem
   token armazenado, e cria a tag git e o GitHub Release

PR sem changeset não publica nada. Nada é commitado na branch do seu PR. Se a
publicação falhar, o próximo run tenta de novo: a versão já está na `main`, e o
`changeset publish` publica o que ainda não está no npm.

Não suba versões, não edite o `CHANGELOG.md` à mão e não rode
`npm run version-packages` localmente: isso consome o changeset antes de ele
chegar à `main` e quebra a versão de teste do PR.

Depois de publicado, atualize os projetos que usam o pacote
(`inmediam_front`, `inmediam_clientes`) com `npm i @inmediam/chat@latest`,
seguindo o fluxo normal de cada projeto, e troque qualquer versão de teste
(`-preview-`) ainda em uso.

> **Configuração única (mantenedor):** em
> `npmjs.com → @inmediam/chat → Settings → Trusted Publishing` ficam dois
> cadastros (provider GitHub Actions, organização `InMediam`, repositório
> `inmediam-chat`): `release.yml` e `preview.yml`, este com "Allow npm
> dist-tag". O `Release` faz push na `main` com o `GITHUB_TOKEN`: se a `main`
> ganhar proteção, ele precisa de permissão para esse push.

---

## Convenções de commit

Usamos [Conventional Commits](https://www.conventionalcommits.org/):

```
<tipo>(<escopo>): <descrição curta>
```

| Tipo | Quando usar |
|------|-------------|
| `feat` | Nova funcionalidade |
| `fix` | Correção de bug |
| `refactor` | Mudança de código sem alterar comportamento |
| `style` | Ajuste visual/formatação sem mudança de comportamento |
| `docs` | Apenas documentação |
| `chore` | Build, tooling, config ou dependências |

Mantenha a linha de assunto com menos de 72 caracteres.
